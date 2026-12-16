"""Testes do motor de calendário Osasco/SP."""

from datetime import date

from app.services.academic_calendar import (
    RecessInterval,
    classify_day,
    classify_range,
    easter_sunday,
    school_days,
)


def test_easter_known_years():
    assert easter_sunday(2025) == date(2025, 4, 20)
    assert easter_sunday(2026) == date(2026, 4, 5)


def test_weekend_not_business_nor_school():
    sat = classify_day(date(2026, 3, 14))
    assert sat.is_weekend
    assert not sat.is_business_day
    assert not sat.is_school_day


def test_national_holiday_consciencia_negra():
    d = classify_day(date(2026, 11, 20))
    assert d.is_holiday
    assert not d.is_business_day
    assert any("Consciência Negra" in m.name for m in d.marks)


def test_sp_state_holiday_july_9():
    d = classify_day(date(2026, 7, 9))
    assert d.is_holiday
    assert any("Constitucionalista" in m.name for m in d.marks)


def test_osasco_emancipation_and_santo_antonio():
    emancip = classify_day(date(2026, 2, 19))
    assert emancip.is_holiday
    assert any("Emancipação" in m.name for m in emancip.marks)

    santo = classify_day(date(2026, 6, 13))
    assert santo.is_holiday
    assert any("Santo Antônio" in m.name for m in santo.marks)


def test_osasco_good_friday_and_corpus_2026():
    # Páscoa 2026-04-05 → Paixão 04-03; Corpus 06-04
    assert classify_day(date(2026, 4, 3)).is_holiday
    assert classify_day(date(2026, 6, 4)).is_holiday


def test_service_pause_blocks_school_day_keeps_business_day():
    pause = RecessInterval(
        start_date=date(2026, 3, 10),
        end_date=date(2026, 3, 24),
        name="Pausa 15 dias — Violino",
        kind="SERVICE_PAUSE",
    )
    mid = classify_day(date(2026, 3, 16), recesses=[pause])  # segunda
    assert mid.is_business_day
    assert mid.is_recess
    assert not mid.is_school_day


def test_school_days_exclude_pause():
    pause = RecessInterval(
        start_date=date(2026, 3, 10),
        end_date=date(2026, 3, 24),
        name="Pausa serviço",
        kind="SERVICE_PAUSE",
    )
    days = school_days(date(2026, 3, 1), date(2026, 3, 31), recesses=[pause])
    assert all(not (date(2026, 3, 10) <= d.date <= date(2026, 3, 24)) for d in days)
    assert any(d.date == date(2026, 3, 25) for d in days)


def test_range_totals_shape():
    days = classify_range(date(2026, 1, 1), date(2026, 1, 31))
    assert len(days) == 31
    assert sum(1 for d in days if d.is_weekend) >= 8
