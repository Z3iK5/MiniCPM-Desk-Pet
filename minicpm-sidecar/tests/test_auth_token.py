"""Security: when MINICPM_AUTH_TOKEN is set (the Electron host always sets
it), mutating POST routes require a matching X-MiniCPM-Token header, while
read-only GETs stay open. This is the shared-token CSRF defense — a
cross-origin page can't read the token, so it can't forge mutating calls
even via the Origin: null / text/plain tricks that defeat CORS.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from gateway import server as server_mod

TOKEN = "s3cr3t-token"


@pytest.fixture
def app_with_token(tmp_path, monkeypatch):
    models = tmp_path / "models"
    models.mkdir()
    model_path = models / "model.gguf"
    model_path.write_bytes(b"x")
    monkeypatch.setenv("MINICPM_MODEL_DIR", str(models))
    monkeypatch.setenv("MINICPM_AUTH_TOKEN", TOKEN)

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
        yield server_mod.build_app(initial_model=model_path)


def test_post_without_token_is_rejected(app_with_token):
    with TestClient(app_with_token) as client:
        r = client.post("/api/load-adapter", json={"path": None})
    assert r.status_code == 403


def test_post_with_wrong_token_is_rejected(app_with_token):
    with TestClient(app_with_token) as client:
        r = client.post(
            "/api/load-adapter", json={"path": None}, headers={"X-MiniCPM-Token": "nope"}
        )
    assert r.status_code == 403


def test_post_with_correct_token_passes_guard(app_with_token):
    with TestClient(app_with_token) as client:
        r = client.post(
            "/api/load-adapter", json={"path": None}, headers={"X-MiniCPM-Token": TOKEN}
        )
    # Correct token clears the auth middleware (handler then returns 200 for
    # the "unload adapter" no-op path).
    assert r.status_code == 200


def test_get_is_open_without_token(app_with_token):
    with TestClient(app_with_token) as client:
        r = client.get("/api/health")
    assert r.status_code == 200


def test_guard_disabled_when_env_unset(tmp_path, monkeypatch):
    """Bare dev runs (no MINICPM_AUTH_TOKEN) keep the routes open."""
    models = tmp_path / "models"
    models.mkdir()
    model_path = models / "model.gguf"
    model_path.write_bytes(b"x")
    monkeypatch.setenv("MINICPM_MODEL_DIR", str(models))
    monkeypatch.delenv("MINICPM_AUTH_TOKEN", raising=False)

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
        with TestClient(app) as client:
            r = client.post("/api/load-adapter", json={"path": None})
    assert r.status_code == 200
