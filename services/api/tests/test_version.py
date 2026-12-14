import pytest

from app.core.version import get_version, version_payload

pytestmark = pytest.mark.unit


def test_version_semver_shape():
    v = get_version()
    assert v
    parts = v.split(".")
    assert len(parts) >= 2


def test_version_payload():
    payload = version_payload()
    assert payload["name"] == "musicalizar-abda"
    assert payload["api"] == "v1"
    assert payload["version"] == get_version()
