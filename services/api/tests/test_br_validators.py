import pytest

from app.core.br_validators import is_valid_brazilian_mobile_e164, is_valid_cpf

pytestmark = pytest.mark.unit


def test_cpf():
    assert is_valid_cpf("52998224725")
    assert not is_valid_cpf("11111111111")


def test_mobile():
    assert is_valid_brazilian_mobile_e164("+5511990000001")
    assert not is_valid_brazilian_mobile_e164("11990000001")
