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
"""

from pathlib import Path

import numpy as np
import onnx
import torch
from onnx import TensorProto, helper, numpy_helper
from transformers import AutoModelForCausalLM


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


def build(model_name: str, path: Path) -> None:
    model = AutoModelForCausalLM.from_pretrained(model_name, dtype=torch.float32)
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
            {0: dim("batch", min=1), 1: dim("length", min=2, max=256)},
            asked,
            asked,
            {0: dim("cols", min=1)},
        ),
    )
    proto = program.model_proto
    halve(proto)
    strip(proto)
    onnx.checker.check_model(proto)
    part = path.with_suffix(".part")  # so an interrupted build leaves nothing behind
    onnx.save(proto, part)
    part.rename(path)
