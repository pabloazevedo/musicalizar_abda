from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def _normalize_db_url(url: str) -> str:
    if url.startswith("postgresql://") and "+psycopg" not in url:
        return url.replace("postgresql://", "postgresql+psycopg://", 1)
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg://", 1)
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://musicalizar:musicalizar@localhost:5432/musicalizar"
    jwt_access_secret: str = "change-me-in-env-file"
    jwt_access_ttl_seconds: int = 900
    whatsapp_gateway: str = "fake"
    run_seed: bool = False
    port: int = 3000

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_url(cls, v: str) -> str:
        return _normalize_db_url(str(v))


@lru_cache
def get_settings() -> Settings:
    return Settings()
