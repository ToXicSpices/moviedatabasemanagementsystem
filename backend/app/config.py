"""Application configuration loaded from environment variables and .env."""

from dataclasses import dataclass
from pathlib import Path
import os
from dotenv import load_dotenv

# Load backend/.env if present
_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
if _ENV_PATH.exists():
    load_dotenv(_ENV_PATH)


@dataclass(frozen=True)
class Settings:
    database_url: str = os.getenv(
        "DATABASE_URL",
        "postgresql://postgres:postgres@localhost:5432/movie_recommendation_db",
    )
    secret_key: str = os.getenv(
        "SECRET_KEY",
        "mrs-phase3-dev-secret-change-in-production",
    )
    token_ttl_hours: int = int(os.getenv("TOKEN_TTL_HOURS", "24"))
    cors_origins_raw: str = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
    )

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.cors_origins_raw.split(",") if o.strip()]


settings = Settings()
