"""Environment configuration for the chatbot service."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


class Settings(BaseSettings):
    host: str = "0.0.0.0"
    port: int = 8000

    database_url: str = "postgresql://postgres:postgres@localhost:5433/universal_herbal?schema=public"

    # Google Gemini API key. Empty means "use the built-in rules engine".
    google_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # Shared secret sent by the Next.js BFF in the X-Chatbot-Key header.
    chatbot_api_key: str = ""

    cors_origin: str = "http://localhost:3000"
    max_tool_rounds: int = 4

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
