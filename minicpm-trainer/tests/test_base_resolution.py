"""Base-model spec resolution.

The whole point of accepting a .gguf is that a training run reuses the
weights the app already downloaded. Get the split wrong and
from_pretrained() is handed a file path where it expects a directory —
which fails late, after the user has waited through a dataset pass.

resolve_base() lives in train.py but imports no torch, so this runs in
the same dependency-free suite as the dataset and eval-scoring tests.
"""

import os

from trainer.train import resolve_base


def test_hf_repo_id_passes_through_untouched():
    src, kw = resolve_base("openbmb/MiniCPM5-1B")
    assert src == "openbmb/MiniCPM5-1B"
    assert kw == {}


def test_local_hf_directory_passes_through_untouched():
    src, kw = resolve_base("/models/MiniCPM5-1B")
    assert src == "/models/MiniCPM5-1B"
    assert kw == {}


def test_gguf_splits_into_directory_plus_gguf_file():
    src, kw = resolve_base("/models/MiniCPM5-1B-Q8_0.gguf")
    assert src == "/models"
    assert kw == {"gguf_file": "MiniCPM5-1B-Q8_0.gguf"}


def test_gguf_extension_match_is_case_insensitive():
    _, kw = resolve_base("/models/Model.GGUF")
    assert kw == {"gguf_file": "Model.GGUF"}


def test_relative_gguf_is_absolutised():
    # from_pretrained() resolves relative paths against cwd, and the trainer
    # is spawned with cwd set to the trainer dir, not the model dir.
    src, kw = resolve_base("weights/model.gguf")
    assert os.path.isabs(src)
    assert src.endswith(os.path.join("weights"))
    assert kw == {"gguf_file": "model.gguf"}
