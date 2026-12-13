"""Colour for words: hue from meaning, saturation from how much meaning a word carries.

Each distinct word is embedded with a sentence-embedding model. The content
words' embeddings are projected onto their two main axes of variation, and a
word's angle in that plane becomes its hue, so words that mean similar things
share a colour and a coherent phrase looks harmonious. Two groups of anchor
words fix the wheel's rotation and direction, so the colours mean roughly the
same thing whatever text the words come from: grief is violet, solid things
are green.

Saturation comes from frequency in English (wordfreq): "the", "of", "and" are
almost grey; rare content words are vivid. Lightness is constant, so every
word is equally legible on a dark ground.

PYTHONPATH=. uv run python experiments/colors.py aq1     # prints the soup's words around the wheel
"""

import json
import math
import sys
from pathlib import Path

import numpy as np

CACHE = Path(__file__).parent.parent / "cache"
EMBEDDER = "sentence-transformers/all-mpnet-base-v2"
ANCHOR_HUE = {  # OKLCH hue (degrees) each anchor group should land on
    "grief": (["sorrow", "grief", "despair", "misery", "anguish"], 290.0),
    "things": (["stone", "door", "tree", "house", "table"], 150.0),
}
LIGHTNESS, CHROMA = 0.84, 0.15
FUNCTION_ZIPF, CONTENT_ZIPF = 6.4, 4.6  # grey above the first, vivid below the second


def embed(words: list[str]) -> np.ndarray:
    import torch
    from transformers import AutoModel, AutoTokenizer

    tok = AutoTokenizer.from_pretrained(EMBEDDER, local_files_only=True)
    model = AutoModel.from_pretrained(EMBEDDER, local_files_only=True).eval()
    with torch.no_grad():
        enc = tok([w.lower() for w in words], padding=True, return_tensors="pt")
        out = model(**enc).last_hidden_state
        mask = enc["attention_mask"].unsqueeze(-1)
        emb = ((out * mask).sum(1) / mask.sum(1)).numpy()
    return emb / np.linalg.norm(emb, axis=1, keepdims=True)


def oklch_to_hex(L: float, C: float, h_deg: float) -> str:
    """OKLCH -> sRGB hex, lowering chroma until the colour fits the gamut."""
    h = math.radians(h_deg)
    while True:
        a, b = C * math.cos(h), C * math.sin(h)
        l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
        m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
        s_ = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
        rgb = (
            4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
            -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
            -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_,
        )
        if all(-1e-4 <= c <= 1 + 1e-4 for c in rgb) or C < 1e-3:
            break
        C *= 0.95
    out = []
    for c in rgb:
        c = min(1.0, max(0.0, c))
        c = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
        out.append(round(255 * c))
    return "#{:02x}{:02x}{:02x}".format(*out)


def word_styles(words: list[str]) -> dict[str, dict]:
    """{word: {"c": hex colour, "h": hue in degrees, "k": content-ness 0..1}}"""
    from wordfreq import zipf_frequency

    words = sorted(set(words))
    anchors = [w for group, _ in ANCHOR_HUE.values() for w in group]
    emb = embed(words + anchors)
    zipf = np.array([zipf_frequency(w.lower(), "en") for w in words])
    content = np.clip((FUNCTION_ZIPF - zipf) / (FUNCTION_ZIPF - CONTENT_ZIPF), 0, 1)

    core = emb[: len(words)][content > 0.5]
    centre = core.mean(0)
    axes = np.linalg.svd(core - centre, full_matrices=False)[2][:2]
    plane = (emb - centre) @ axes.T
    angle = np.degrees(np.arctan2(plane[:, 1], plane[:, 0]))

    def group_angle(k: int) -> float:
        start = len(words) + sum(len(g) for g, _ in list(ANCHOR_HUE.values())[:k])
        p = plane[start : start + len(list(ANCHOR_HUE.values())[k][0])].mean(0)
        return math.degrees(math.atan2(p[1], p[0]))

    (_, hue_a), (_, hue_b) = ANCHOR_HUE.values()
    ang_a, ang_b = group_angle(0), group_angle(1)
    # the wheel may need mirroring so that both anchors land near their hues
    want = (hue_b - hue_a + 180) % 360 - 180
    got = (ang_b - ang_a + 180) % 360 - 180
    sign = (
        1.0
        if abs((got - want + 180) % 360 - 180) <= abs((-got - want + 180) % 360 - 180)
        else -1.0
    )
    hue = (hue_a + sign * (angle[: len(words)] - ang_a)) % 360

    # spread the hues: content words should use the whole wheel, not one crowded arc
    order = np.argsort(hue)
    weight = np.maximum(content[order], 0.05)
    even = (np.cumsum(weight) - weight / 2) / weight.sum() * 360
    spread = np.empty_like(hue)
    spread[order] = even
    # keep the anchor rotation: turn the evened wheel so it agrees with the raw one on average
    turn = np.degrees(
        np.angle(np.sum(weight * np.exp(1j * np.radians(hue[order] - even))))
    )
    hue = (spread + turn) % 360

    return {
        w: {
            "c": oklch_to_hex(LIGHTNESS, CHROMA * (0.1 + 0.9 * float(k)), float(h)),
            "h": round(float(h), 1),
            "k": round(float(k), 2),
        }
        for w, h, k in zip(words, hue, content)
    }


if __name__ == "__main__":
    data = json.loads((CACHE / f"soup_{sys.argv[1]}.json").read_text())
    styles = word_styles(data["words"])
    by_hue = sorted((s["h"], w) for w, s in styles.items() if s["k"] > 0.5)
    for lo in range(0, 360, 30):
        row = [w for h, w in by_hue if lo <= h < lo + 30]
        print(f"{lo:3d}-{lo + 30:3d}  {' '.join(row)[:200]}")
    print("grey:", " ".join(w for w, s in styles.items() if s["k"] <= 0.5)[:300])
