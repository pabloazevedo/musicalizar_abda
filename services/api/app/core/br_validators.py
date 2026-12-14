import re
from datetime import date, datetime

BRAZIL_UFS = frozenset(
    {
        "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
        "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
        "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    }
)


def only_digits(value: str | None) -> str:
    return re.sub(r"\D", "", value or "")


def normalize_cpf(value: str) -> str:
    return only_digits(value)


def normalize_cep(value: str) -> str:
    return only_digits(value)[:8]


def is_valid_cpf(raw: str | None) -> bool:
    cpf = only_digits(raw)
    if len(cpf) != 11 or re.match(r"^(\d)\1{10}$", cpf):
        return False
    total = sum(int(cpf[i]) * (10 - i) for i in range(9))
    rev = (total * 10) % 11
    if rev == 10:
        rev = 0
    if rev != int(cpf[9]):
        return False
    total = sum(int(cpf[i]) * (11 - i) for i in range(10))
    rev = (total * 10) % 11
    if rev == 10:
        rev = 0
    return rev == int(cpf[10])


def is_valid_brazilian_mobile_e164(raw: str | None) -> bool:
    return bool(re.match(r"^\+55[1-9]\d9\d{8}$", raw or ""))


def is_valid_uf(raw: str | None) -> bool:
    return bool(raw) and raw.upper() in BRAZIL_UFS


def age_from_birth_date(iso_date: str | date, now: date | None = None) -> int:
    birth = iso_date if isinstance(iso_date, date) else datetime.fromisoformat(str(iso_date)).date()
    today = now or date.today()
    age = today.year - birth.year
    if (today.month, today.day) < (birth.month, birth.day):
        age -= 1
    return age
