"""Pydantic request and response schemas aligned with Phase 2 PostgreSQL constraints."""

from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator


def _strip_non_empty(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} cannot be blank.")
    return cleaned


# ---------------------------------------------------------------------------
# Auth & User Schemas
# ---------------------------------------------------------------------------

class RegisterRequest(BaseModel):
    name: str = Field(..., max_length=100)
    email: str = Field(..., max_length=255)
    password: str = Field(..., min_length=6, max_length=128)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_non_empty(v, "Name")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = _strip_non_empty(v, "Email").lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class ProfileUpdateRequest(BaseModel):
    name: str = Field(..., max_length=100)
    email: str = Field(..., max_length=255)
    new_password: str | None = Field(default=None, min_length=6, max_length=128)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_non_empty(v, "Name")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = _strip_non_empty(v, "Email").lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned


class AdminUserCreateRequest(RegisterRequest):
    role: Literal["user", "admin"] = "user"


class AdminUserUpdateRequest(BaseModel):
    name: str = Field(..., max_length=100)
    email: str = Field(..., max_length=255)
    role: Literal["user", "admin"]
    new_password: str | None = Field(default=None, min_length=6, max_length=128)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_non_empty(v, "Name")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = _strip_non_empty(v, "Email").lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned


# ---------------------------------------------------------------------------
# Catalog Schemas (Movies, Genres, Actors)
# ---------------------------------------------------------------------------

class GenrePayload(BaseModel):
    genre_name: str = Field(..., max_length=100)

    @field_validator("genre_name")
    @classmethod
    def validate_genre_name(cls, v: str) -> str:
        return _strip_non_empty(v, "Genre name")


class ActorPayload(BaseModel):
    name: str = Field(..., max_length=100)
    date_of_birth: date | None = None

    @field_validator("name")
    @classmethod
    def validate_actor_name(cls, v: str) -> str:
        return _strip_non_empty(v, "Actor name")


class CastAssignment(BaseModel):
    actor_id: int | None = Field(default=None, ge=1)
    actor_name: str | None = Field(default=None, max_length=100)
    date_of_birth: date | None = None
    playing: str | None = Field(default=None, max_length=100)

    @field_validator("actor_name")
    @classmethod
    def clean_actor_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    @field_validator("playing")
    @classmethod
    def clean_playing(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    @model_validator(mode="after")
    def validate_actor_reference(self) -> "CastAssignment":
        if self.actor_id is None and not self.actor_name:
            raise ValueError("Each cast entry must include an actor_id or actor_name.")
        return self


class MoviePayload(BaseModel):
    title: str = Field(..., max_length=255)
    release_year: int = Field(..., ge=1888, le=2100)
    runtime: int = Field(..., gt=0, le=1000)
    description: str | None = None
    genre_ids: list[int] = Field(default_factory=list)
    cast: list[CastAssignment] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        return _strip_non_empty(v, "Title")

    @field_validator("description")
    @classmethod
    def clean_description(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


# ---------------------------------------------------------------------------
# Watchlist & Rating Schemas
# ---------------------------------------------------------------------------

class WatchlistPayload(BaseModel):
    name: str = Field(..., max_length=100)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_non_empty(v, "Watchlist name")


class WatchlistMovieAddRequest(BaseModel):
    movie_id: int = Field(..., ge=1)
    status: Literal["planned", "watched"] = "planned"


class WatchlistMovieStatusUpdate(BaseModel):
    status: Literal["planned", "watched"]


class RatingUpsertRequest(BaseModel):
    rating_value: float = Field(..., ge=1.0, le=10.0)
    review_text: str | None = Field(default=None, max_length=2000)

    @field_validator("rating_value")
    @classmethod
    def round_single_decimal(cls, v: float) -> float:
        rounded = round(float(v), 1)
        if rounded < 1.0 or rounded > 10.0:
            raise ValueError("Rating must be between 1.0 and 10.0.")
        return rounded

    @field_validator("review_text")
    @classmethod
    def clean_review_text(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None
