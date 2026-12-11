import os
from pathlib import Path

import pytest


@pytest.fixture(autouse=True)
def test_environment(tmp_path, monkeypatch):
    monkeypatch.setenv("ROUTE_SERVICE_TOKEN", "test-internal-token")
    monkeypatch.setenv("ROUTE_SERVICE_DATA_DIR", str(tmp_path / "processed"))
