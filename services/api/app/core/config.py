from functools import lru_cache

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_JWT_SECRET = "change-me-in-env-file"
MIN_PROD_JWT_SECRET_LENGTH = 32


def _normalize_db_url(url: str) -> str:
    if url.startswith("postgresql://") and "+psycopg" not in url:
        return url.replace("postgresql://", "postgresql+psycopg://", 1)
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg://", 1)
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    database_url: str = "postgresql+psycopg://musicalizar:musicalizar@localhost:5432/musicalizar"
    jwt_access_secret: str = DEFAULT_JWT_SECRET
    jwt_access_ttl_seconds: int = 900
    whatsapp_gateway: str = "fake"
    whatsapp_cloud_token: str = ""
    whatsapp_cloud_phone_number_id: str = ""
    whatsapp_cloud_api_version: str = ""
    settings_encryption_key: str = ""
    run_seed: bool = False
    port: int = 3000

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_url(cls, v: str) -> str:
        return _normalize_db_url(str(v))

    @property
    def is_production(self) -> bool:
        return self.app_env.strip().lower() == "production"

    @model_validator(mode="after")
    def _production_secrets(self) -> "Settings":
        if self.is_production and (
            self.jwt_access_secret == DEFAULT_JWT_SECRET or len(self.jwt_access_secret) < MIN_PROD_JWT_SECRET_LENGTH
        ):
            raise ValueError(
                f"APP_ENV=production exige JWT_ACCESS_SECRET próprio com ao menos {MIN_PROD_JWT_SECRET_LENGTH} caracteres"
            )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
