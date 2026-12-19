"""What the scripts in this folder share: finding runs, and lifespans with the
tank still running at the end.

A run is cache/coherence/<group>_s<seed>.json, written by run_tank.js. Words are
numbered one by one, so the same word printed twice is two words; a string's key
is the numbers of its words' types, which is what a judge scores.
"""

import argparse
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]


def arguments(doc: str) -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(description=doc.splitlines()[0])
    ap.add_argument("--dir", type=Path, default=ROOT / "cache" / "coherence")
    return ap


def run_files(folder: Path, group: str) -> list[Path]:
    files = sorted(
        p for p in folder.glob(f"{group}_s*.json") if p.suffixes == [".json"]
    )
    if not files:
        raise SystemExit(f"no runs of {group!r} in {folder}")
    return files


class Run:
    def __init__(self, path: Path):
        self.path = path
        self.__dict__.update(json.loads(path.read_text()))
        self.end = 60 * len(self.rows)
        self.breaks: dict[tuple, list] = {}
        for x in self.broke:
            self.breaks.setdefault((x["a"], x["b"]), []).append(x["t"])

    def key(self, words) -> str:
        return ",".join(str(self.type[w]) for w in words)

    def scores(self, kind: str, judge: str):
        """What judge.py wrote for this run, or None."""
        p = self.path.with_suffix(f".{kind}.{judge}.json")
        return json.loads(p.read_text()) if p.exists() else None

    def joint_ends(self, words, t: float) -> list[float]:
        """When each joint of a string seen at second t breaks (infinity: never did)."""
        return [
            next((u for u in self.breaks.get(j, ()) if u > t), np.inf)
            for j in zip(words, words[1:])
        ]


def lifespan(life, ended, cap: float = 30) -> tuple[float, float]:
    """Kaplan-Meier median, and mean over the first `cap` minutes."""
    t, at = np.unique(life, return_inverse=True)
    gone = np.bincount(at, weights=ended, minlength=len(t))
    left = len(life) - np.r_[0, np.cumsum(np.bincount(at, minlength=len(t)))[:-1]]
    s = np.cumprod(1 - gone / left)
    median = t[np.argmax(s <= 0.5)] if (s <= 0.5).any() else np.nan
    early = t < cap
    edges = np.r_[0, t[early], cap]
    return median, float((np.diff(edges) * np.r_[1, s[early]]).sum())


def ranked(x, k: int) -> np.ndarray:
    """Which k-th of the values each falls in, 0 the lowest."""
    return np.argsort(np.argsort(x, kind="stable"), kind="stable") * k // len(x)


def show(values, places: int = 2) -> str:
    """A mean, and the run by run figures behind it."""
    each = " ".join(f"{v:.{places}f}" for v in values)
    return f"{np.nanmean(values):.{places}f} ({each})"
