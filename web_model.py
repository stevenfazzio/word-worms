"""Turn a Hugging Face causal language model into one file the page can run.

The tank asks a model very little: how likely certain tokens are at certain places.
So the file takes token ids and those places, and gives back only the answers, not
the whole vocabulary at every position:

  ids     batch x length   token ids, padded on the right with anything
  at      asked            which positions to look at, counted along the flattened ids
  target  asked            the token that comes next at each of them
  cols    cols             tokens to report on at every one of them
  ->
  tail    asked            log P(target)
  rows    asked x cols     log P(each of cols)

Every position sees only what is to its left, so the padding is never seen. Weights
are stored at half precision, which halves the download, and widened when loaded.

It is made here rather than fetched ready-made: the browser build of pythia-31m on
Hugging Face (Xenova/pythia-31m) holds different weights from EleutherAI's model, so
a bond scale measured on one is wrong for the other.

There are two ways to write that file. `export` lets PyTorch do it, for any model, and
the page runs the result on the CPU. `compact` writes Llama-style models out by hand
with ONNX Runtime's combined operators. Both give the same numbers, but for
SmolLM2-135M the first takes some 2,600 steps and the second 467, and on a graphics
chip every step has a fixed cost: the second answers the tank about twice as fast.
"""

import functools
import hashlib
from pathlib import Path

import numpy as np
import onnx
import torch
from onnx import TensorProto, helper, numpy_helper
from transformers import AutoConfig, AutoModelForCausalLM

from score import revision

LONGEST = 256  # tokens in a sequence


class Asked(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.body, self.head = model.base_model, model.get_output_embeddings()

    def forward(self, ids, at, target, cols):
        h = self.body(input_ids=ids, use_cache=False).last_hidden_state
        lp = torch.log_softmax(self.head(h.reshape(-1, h.shape[-1])[at]), -1)
        return lp.gather(1, target[:, None])[:, 0], lp[:, cols]


def halve(proto) -> None:
    """Store the large weights as float16, each followed by a cast back to float32."""
    g, casts = proto.graph, []
    for t in g.initializer:
        if t.data_type == TensorProto.FLOAT and np.prod(t.dims) > 64:
            name, a = t.name, numpy_helper.to_array(t)
            t.CopyFrom(numpy_helper.from_array(a.astype(np.float16), name + "_half"))
            casts.append(
                helper.make_node("Cast", [t.name], [name], to=TensorProto.FLOAT)
            )
    nodes = casts + list(g.node)
    del g.node[:]
    g.node.extend(nodes)


def strip(proto) -> None:
    """Drop the exporter's notes: they name files and folders on this computer."""
    g = proto.graph
    parts = [proto, g, *g.node, *g.initializer, *g.input, *g.output, *g.value_info]
    for x in parts + list(proto.functions):
        x.ClearField("metadata_props")
        x.ClearField("doc_string")


def export(model):
    ids = torch.randint(5, 500, (3, 7))  # an example; only its shape matters
    at, target = torch.tensor([2, 9, 11, 20, 5]), torch.tensor([5, 6, 7, 8, 9])
    dim = torch.export.Dim
    asked = {0: dim("asked", min=1)}
    program = torch.onnx.export(
        Asked(model).eval(),
        (ids, at, target, torch.arange(100, 111)),
        dynamo=True,
        verbose=False,
        opset_version=18,
        input_names=["ids", "at", "target", "cols"],
        output_names=["tail", "rows"],
        dynamic_shapes=(
            {0: dim("batch", min=1), 1: dim("length", min=2, max=LONGEST)},
            asked,
            asked,
            {0: dim("cols", min=1)},
        ),
    )
    proto = program.model_proto
    halve(proto)
    strip(proto)
    onnx.checker.check_model(proto)
    return proto


def on_gpu(model_name: str) -> bool:
    """Whether the page runs this model on the graphics chip: whether `compact` can
    write it, which takes a plain Llama."""
    c = AutoConfig.from_pretrained(model_name, revision=revision(model_name))
    rope = getattr(c, "rope_parameters", None) or {}
    return (
        c.model_type == "llama"
        and c.hidden_act == "silu"
        and not c.attention_bias
        and not c.mlp_bias
        and rope.get("rope_type", "default") == "default"
        and c.head_dim * c.num_attention_heads == c.hidden_size
    )


def compact(model):
    c, sd = model.config, {k: v.numpy() for k, v in model.state_dict().items()}
    nodes, inits = [], []

    def const(name, a):
        inits.append(numpy_helper.from_array(np.asarray(a), name))
        return name

    def op(kind, inputs, out, domain="", **attrs):
        nodes.append(helper.make_node(kind, inputs, [out], out, domain=domain, **attrs))
        return out

    def norm(x, name, out):
        return op(
            "SimplifiedLayerNormalization",
            [x, const(name, sd[name])],
            out,
            axis=-1,
            epsilon=c.rms_norm_eps,
            stash_type=1,
        )

    def linear(x, name, out):
        return op("MatMul", [x, const(name, sd[name].T)], out)

    turn = np.outer(np.arange(LONGEST), model.model.rotary_emb.inv_freq.double())
    const("cos", np.cos(turn).astype(np.float32))
    const("sin", np.sin(turn).astype(np.float32))
    const("first", np.array([0]))
    const("second", np.array(1))
    const("one", np.array([1]))
    const("flat", np.array([-1, c.hidden_size]))
    # attention wants the length, and each row's last position; none is padded, because
    # padding on the right is never seen
    op("Shape", ["ids"], "shape")
    op("Gather", ["shape", "second"], "length64")
    op("Cast", ["length64"], "length", to=TensorProto.INT32)
    op("Sub", ["length64", "second"], "end64")
    op("Cast", ["end64"], "end", to=TensorProto.INT32)
    op("Gather", ["shape", "first"], "batch")
    op("Expand", ["end", "batch"], "ends")

    words = "model.embed_tokens.weight"
    x = op("Gather", [const(words, sd[words]), "ids"], "embedded")
    for i in range(c.num_hidden_layers):
        at, to = f"model.layers.{i}.", f"layer{i}_"
        h = norm(x, at + "input_layernorm.weight", to + "norm1")
        qkv = [linear(h, f"{at}self_attn.{k}_proj.weight", to + k) for k in "qkv"]
        h = op(
            "GroupQueryAttention",
            [*qkv, "", "", "ends", "length", "cos", "sin"],
            to + "attention",
            domain="com.microsoft",
            num_heads=c.num_attention_heads,
            kv_num_heads=c.num_key_value_heads,
            do_rotary=1,
        )
        h = linear(h, at + "self_attn.o_proj.weight", to + "o")
        x = op("Add", [x, h], to + "mid")
        h = norm(x, at + "post_attention_layernorm.weight", to + "norm2")
        gate = linear(h, at + "mlp.gate_proj.weight", to + "gate")
        gate = op("Mul", [gate, op("Sigmoid", [gate], to + "sigmoid")], to + "silu")
        h = op("Mul", [gate, linear(h, at + "mlp.up_proj.weight", to + "up")], to + "h")
        h = linear(h, at + "mlp.down_proj.weight", to + "down")
        x = op("Add", [x, h], to + "out")
    x = op("Reshape", [norm(x, "model.norm.weight", "normed"), "flat"], "places")
    x = op("Gather", [x, "at"], "wanted")
    if not c.tie_word_embeddings:
        words = const("lm_head.weight", sd["lm_head.weight"])
    op("LogSoftmax", [op("Gemm", [x, words], "logits", transB=1)], "logprobs", axis=-1)
    op("Unsqueeze", ["target", "one"], "target2")
    op("GatherElements", ["logprobs", "target2"], "tail2", axis=1)
    op("Squeeze", ["tail2", "one"], "tail")
    op("Gather", ["logprobs", "cols"], "rows", axis=1)

    def info(name, kind, *shape):
        return helper.make_tensor_value_info(name, kind, shape)

    whole, real = TensorProto.INT64, TensorProto.FLOAT
    graph = helper.make_graph(
        nodes,
        "tank",
        [
            info("ids", whole, "batch", "length"),
            info("at", whole, "asked"),
            info("target", whole, "asked"),
            info("cols", whole, "cols"),
        ],
        [info("tail", real, "asked"), info("rows", real, "asked", "cols")],
        inits,
    )
    opsets = [helper.make_opsetid("", 18), helper.make_opsetid("com.microsoft", 1)]
    proto = helper.make_model(graph, opset_imports=opsets, ir_version=10)
    halve(proto)
    return proto  # onnx's own checker does not know the combined operators


def build(model_name: str, path: Path) -> None:
    model = AutoModelForCausalLM.from_pretrained(
        model_name, revision=revision(model_name), dtype=torch.float32
    )
    proto = (compact if on_gpu(model_name) else export)(model.eval())
    part = path.with_suffix(".part")  # so an interrupted build leaves nothing behind
    onnx.save(proto, part)
    part.rename(path)


@functools.cache
def version(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha1").hexdigest()[:10]


@functools.cache
def largest(path: Path) -> int:
    """The bytes the biggest weight fills once widened: one buffer has to hold it."""
    graph = onnx.load(path, load_external_data=False).graph
    return max(4 * int(np.prod(t.dims)) for t in graph.initializer)
