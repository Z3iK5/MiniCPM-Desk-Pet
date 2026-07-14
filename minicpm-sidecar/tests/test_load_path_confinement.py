"""Security regression: /api/load-model and /api/load-adapter must refuse
paths outside the configured model / adapter roots.

The gateway has no per-request auth and permissive-ish CORS, so a forged
(CSRF) request must not be able to make llama-server load an arbitrary
.gguf sitting anywhere on the user's disk. See SECURITY-FINDINGS.md.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from gateway import server as server_mod


@pytest.fixture
def app_with_roots(tmp_path, monkeypatch):
    """App whose adapter root is tmp/adapters and model root is
    tmp/models, with one in-root adapter and one rogue .gguf outside."""
    models = tmp_path / "models"
    adapters = tmp_path / "adapters"
    models.mkdir()
    adapters.mkdir()
    model_path = models / "model.gguf"
    model_path.write_bytes(b"x")
    (adapters / "lora_ok.gguf").write_bytes(b"x")

    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "evil.gguf").write_bytes(b"x")

    monkeypatch.setenv("MINICPM_MODEL_DIR", str(models))
    monkeypatch.setenv("MINICPM_ADAPTER_DIR", str(adapters))

    with patch.object(server_mod, "LlamaServer") as MockLlama:
        inst = MockLlama.return_value
        inst.start = AsyncMock()
        inst.stop = AsyncMock()
        inst.health = AsyncMock(return_value={"ok": True})
        inst.model_path = model_path
        inst.port = 12345
        inst.alive = True
        inst.adapter_paths = []
        inst.adapter_id_for = lambda p: None
        inst.reload_adapters = AsyncMock()
        inst.swap_model = AsyncMock()
        app = server_mod.build_app(initial_model=model_path)
        yield app, adapters, model_path, outside / "evil.gguf", inst


def test_load_model_rejects_out_of_root_path(app_with_roots):
    app, _adapters, _model, evil, inst = app_with_roots
    with TestClient(app) as client:
        r = client.post("/api/load-model", json={"path": str(evil)})
    assert r.status_code == 403
    inst.swap_model.assert_not_called()


def test_load_adapter_rejects_out_of_root_path(app_with_roots):
    app, _adapters, _model, evil, inst = app_with_roots
    with TestClient(app) as client:
        r = client.post("/api/load-adapter", json={"path": str(evil)})
    assert r.status_code == 403
    inst.reload_adapters.assert_not_called()


def test_load_adapter_allows_in_root_path(app_with_roots):
    app, adapters, _model, _evil, _inst = app_with_roots
    ok = adapters / "lora_ok.gguf"
    with TestClient(app) as client:
        r = client.post("/api/load-adapter", json={"path": str(ok)})
    # In-root path passes the guard (may still 200 or 500 depending on the
    # mocked reload, but it must NOT be the 403 confinement rejection).
    assert r.status_code != 403


def test_path_within_roots_blocks_traversal(tmp_path):
    root = tmp_path / "adapters"
    root.mkdir()
    inside = root / "a.gguf"
    inside.write_bytes(b"x")
    outside = tmp_path / "secrets.gguf"
    outside.write_bytes(b"x")
    assert server_mod._path_within_roots(inside, [root]) is True
    # `..` escape resolves out of root and is rejected.
    assert server_mod._path_within_roots(root / ".." / "secrets.gguf", [root]) is False
    assert server_mod._path_within_roots(outside, [root]) is False
