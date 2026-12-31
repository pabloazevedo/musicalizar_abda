from datetime import date

import pytest

from app.services.delivery_package import months_in_range
from app.services.territory import NOT_INFORMED, ascii_key, cras_for, normalize_city, normalize_neighborhood

pytestmark = pytest.mark.unit


def test_normalize_neighborhood_expands_abbreviations_and_titles():
    assert normalize_neighborhood("jd. piratininga") == "Jardim Piratininga"
    assert normalize_neighborhood("  VL  YARA ") == "Vila Yara"
    assert normalize_neighborhood("parque dos principes") == "Parque dos Principes"
    assert normalize_neighborhood("Sao Pedro") == "São Pedro"
    assert normalize_neighborhood(None) == NOT_INFORMED
    assert normalize_neighborhood("  ") == NOT_INFORMED


def test_same_neighborhood_spelled_differently_collapses():
    variants = ["Jd Piratininga", "jardim piratininga", "JD. PIRATININGA"]
    assert {normalize_neighborhood(v) for v in variants} == {"Jardim Piratininga"}


def test_cras_unmapped_and_not_informed():
    assert cras_for("Bairro Inexistente") == "Não mapeado"
    assert cras_for(NOT_INFORMED) == NOT_INFORMED


def test_ascii_key_and_city():
    assert ascii_key("São  Paulo") == "sao paulo"
    assert normalize_city("osasco") == "Osasco"


def test_months_in_range_crosses_year():
    assert months_in_range(date(2025, 11, 15), date(2026, 2, 1)) == [
        (2025, 11),
        (2025, 12),
        (2026, 1),
        (2026, 2),
    ]
