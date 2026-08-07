from pydantic import field_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "LifeReview API"
    # SQLite for zero-dependency local dev; set DATABASE_URL=postgresql+psycopg://... for Postgres
    database_url: str = "sqlite:///./lifereview.db"
    secret_key: str = "dev-secret-change-in-production!!"
    google_client_id: str | None = None  # enables "Sign in with Google" when set
    anthropic_api_key: str | None = None  # enables the AI Copilot when set
    access_token_ttl_minutes: int = 60 * 24 * 7
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3001"]
    # Bayesian shrinkage prior: minimum effective votes and global prior mean
    rating_prior_count: int = 10
    rating_prior_mean: float = 3.6

    @field_validator("database_url")
    @classmethod
    def _normalize_db_scheme(cls, v: str) -> str:
        # Hosting providers hand out postgres:// URLs; SQLAlchemy needs the psycopg driver spelled out
        if v.startswith("postgres://"):
            v = "postgresql://" + v[len("postgres://"):]
        if v.startswith("postgresql://"):
            v = "postgresql+psycopg://" + v[len("postgresql://"):]
        return v

    class Config:
        env_file = ".env"


settings = Settings()
