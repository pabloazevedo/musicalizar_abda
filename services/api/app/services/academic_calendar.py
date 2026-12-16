"""Calendário letivo do Instituto Abda — Osasco/SP.

Classifica dias (fim de semana, feriados nacionais/estaduais/municipais,
recessos cadastrados) e define dias úteis / dias letivos.

Fontes oficiais (consultadas na implementação):
- Feriados nacionais: Lei 662/1949 (redação Lei 10.607/2002); Lei 6.802/1980
  (12/out); Lei 14.759/2023 (20/nov Consciência Negra).
- Feriados em geral / data magna estadual / religiosos municipais: Lei 9.093/1995.
- SP — 9 de julho (Revolução Constitucionalista): data magna do Estado.
- Osasco — feriados municipais e calendário anual: Decretos municipais
  nº 14.514/2024 e nº 14.952/2025 (IOMO / Prefeitura de Osasco).
  Fixos: 19/02 Emancipação; 13/06 Santo Antônio; Paixão de Cristo; Corpus Christi.

Pontos facultativos (Carnaval, emendas etc. nos decretos de expediente) NÃO
suspendem automaticamente o calendário letivo (Lei 662/1949 art. 3º).

A ONG não possui recesso geral: pausas típicas (~15 dias) são por serviço/turma
e devem ser cadastradas e exibidas nas listas de presença daquele serviço.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from enum import Enum
from typing import Iterable, Sequence


class DayKind(str, Enum):
    WEEKDAY = "WEEKDAY"
    WEEKEND = "WEEKEND"
    NATIONAL_HOLIDAY = "NATIONAL_HOLIDAY"
    STATE_HOLIDAY = "STATE_HOLIDAY"
    MUNICIPAL_HOLIDAY = "MUNICIPAL_HOLIDAY"
    RECESS = "RECESS"


@dataclass(frozen=True)
class CalendarMark:
    kind: DayKind
    name: str
    source: str | None = None


@dataclass(frozen=True)
class DayInfo:
    date: date
    marks: tuple[CalendarMark, ...]
    is_weekend: bool
    is_holiday: bool
    is_recess: bool
    is_business_day: bool
    """Dia útil civil: segunda–sexta e sem feriado (nacional/estadual/municipal)."""
    is_school_day: bool
    """Dia letivo: dia útil e fora de recesso cadastrado."""
    label: str


@dataclass(frozen=True)
class RecessInterval:
    start_date: date
    end_date: date
    name: str
    kind: str = "RECESS"


def easter_sunday(year: int) -> date:
    """Algoritmo de Meeus/Jones/Butcher — Páscoa gregoriana."""
    a = year % 19
    b = year // 100
    c = year % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    el = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * el) // 451
    month = (h + el - 7 * m + 114) // 31
    day = ((h + el - 7 * m + 114) % 31) + 1
    return date(year, month, day)


def _national_fixed(year: int) -> list[tuple[date, str, str]]:
    return [
        (date(year, 1, 1), "Confraternização Universal", "Lei 662/1949 (Lei 10.607/2002)"),
        (date(year, 4, 21), "Tiradentes", "Lei 662/1949 (Lei 10.607/2002)"),
        (date(year, 5, 1), "Dia do Trabalho", "Lei 662/1949 (Lei 10.607/2002)"),
        (date(year, 9, 7), "Independência do Brasil", "Lei 662/1949 (Lei 10.607/2002)"),
        (date(year, 10, 12), "Nossa Senhora Aparecida", "Lei 6.802/1980"),
        (date(year, 11, 2), "Finados", "Lei 662/1949 (Lei 10.607/2002)"),
        (date(year, 11, 15), "Proclamação da República", "Lei 662/1949 (Lei 10.607/2002)"),
        (date(year, 11, 20), "Dia Nacional de Zumbi e da Consciência Negra", "Lei 14.759/2023"),
        (date(year, 12, 25), "Natal", "Lei 662/1949 (Lei 10.607/2002)"),
    ]


def _state_sp(year: int) -> list[tuple[date, str, str]]:
    return [
        (
            date(year, 7, 9),
            "Revolução Constitucionalista de 1932",
            "Data magna do Estado de São Paulo (Lei 9.093/1995 art. 1º, II)",
        ),
    ]


def _municipal_osasco(year: int) -> list[tuple[date, str, str]]:
    easter = easter_sunday(year)
    good_friday = easter - timedelta(days=2)
    corpus_christi = easter + timedelta(days=60)
    return [
        (
            date(year, 2, 19),
            "Emancipação da Cidade de Osasco",
            "Decreto municipal Osasco (ex.: 14.514/2024, 14.952/2025)",
        ),
        (
            good_friday,
            "Paixão de Cristo",
            "Feriado religioso municipal (Lei 9.093/1995) — calendário Osasco",
        ),
        (
            corpus_christi,
            "Corpus Christi",
            "Feriado religioso municipal (Lei 9.093/1995) — calendário Osasco",
        ),
        (
            date(year, 6, 13),
            "Dia de Santo Antônio (padroeiro de Osasco)",
            "Decreto municipal Osasco (ex.: 14.514/2024, 14.952/2025)",
        ),
    ]


def holidays_for_year(year: int) -> dict[date, list[CalendarMark]]:
    by_day: dict[date, list[CalendarMark]] = {}
    for d, name, source in _national_fixed(year):
        by_day.setdefault(d, []).append(
            CalendarMark(DayKind.NATIONAL_HOLIDAY, name, source)
        )
    for d, name, source in _state_sp(year):
        by_day.setdefault(d, []).append(CalendarMark(DayKind.STATE_HOLIDAY, name, source))
    for d, name, source in _municipal_osasco(year):
        by_day.setdefault(d, []).append(
            CalendarMark(DayKind.MUNICIPAL_HOLIDAY, name, source)
        )
    return by_day


def _iter_dates(from_date: date, to_date: date) -> Iterable[date]:
    cur = from_date
    while cur <= to_date:
        yield cur
        cur += timedelta(days=1)


def classify_day(
    day: date,
    *,
    recesses: Sequence[RecessInterval] = (),
    holiday_index: dict[date, list[CalendarMark]] | None = None,
) -> DayInfo:
    marks: list[CalendarMark] = []
    is_weekend = day.weekday() >= 5
    if is_weekend:
        marks.append(
            CalendarMark(
                DayKind.WEEKEND,
                "Sábado" if day.weekday() == 5 else "Domingo",
                "Fim de semana",
            )
        )

    idx = holiday_index if holiday_index is not None else holidays_for_year(day.year)
    for mark in idx.get(day, []):
        marks.append(mark)

    for recess in recesses:
        if recess.start_date <= day <= recess.end_date:
            marks.append(
                    CalendarMark(
                        DayKind.RECESS,
                        recess.name,
                        f"Pausa de serviço ({recess.kind})",
                    )
            )

    is_holiday = any(
        m.kind
        in (
            DayKind.NATIONAL_HOLIDAY,
            DayKind.STATE_HOLIDAY,
            DayKind.MUNICIPAL_HOLIDAY,
        )
        for m in marks
    )
    is_recess = any(m.kind == DayKind.RECESS for m in marks)
    is_business_day = (not is_weekend) and (not is_holiday)
    is_school_day = is_business_day and (not is_recess)

    if not marks:
        label = "Dia útil"
    else:
        # Prefere o motivo “mais forte” para rótulo curto
        priority = {
            DayKind.RECESS: 0,
            DayKind.NATIONAL_HOLIDAY: 1,
            DayKind.STATE_HOLIDAY: 2,
            DayKind.MUNICIPAL_HOLIDAY: 3,
            DayKind.WEEKEND: 4,
            DayKind.WEEKDAY: 5,
        }
        top = sorted(marks, key=lambda m: priority.get(m.kind, 9))[0]
        label = top.name

    return DayInfo(
        date=day,
        marks=tuple(marks),
        is_weekend=is_weekend,
        is_holiday=is_holiday,
        is_recess=is_recess,
        is_business_day=is_business_day,
        is_school_day=is_school_day,
        label=label,
    )


def classify_range(
    from_date: date,
    to_date: date,
    *,
    recesses: Sequence[RecessInterval] = (),
) -> list[DayInfo]:
    if from_date > to_date:
        return []
    years = range(from_date.year, to_date.year + 1)
    holiday_index: dict[date, list[CalendarMark]] = {}
    for y in years:
        holiday_index.update(holidays_for_year(y))
    return [
        classify_day(d, recesses=recesses, holiday_index=holiday_index)
        for d in _iter_dates(from_date, to_date)
    ]


def non_school_days(
    from_date: date,
    to_date: date,
    *,
    recesses: Sequence[RecessInterval] = (),
) -> list[DayInfo]:
    return [d for d in classify_range(from_date, to_date, recesses=recesses) if not d.is_school_day]


def business_days(
    from_date: date,
    to_date: date,
    *,
    recesses: Sequence[RecessInterval] = (),
) -> list[DayInfo]:
    """Dias úteis (ignora recesso — recesso afeta só is_school_day)."""
    return [d for d in classify_range(from_date, to_date, recesses=recesses) if d.is_business_day]


def school_days(
    from_date: date,
    to_date: date,
    *,
    recesses: Sequence[RecessInterval] = (),
) -> list[DayInfo]:
    return [d for d in classify_range(from_date, to_date, recesses=recesses) if d.is_school_day]


def day_info_public(info: DayInfo) -> dict:
    return {
        "date": info.date.isoformat(),
        "label": info.label,
        "isWeekend": info.is_weekend,
        "isHoliday": info.is_holiday,
        "isRecess": info.is_recess,
        "isBusinessDay": info.is_business_day,
        "isSchoolDay": info.is_school_day,
        "marks": [
            {"kind": m.kind.value, "name": m.name, "source": m.source} for m in info.marks
        ],
    }
