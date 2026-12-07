"""Main FastAPI application for the CSE 412 Movie Recommendation System."""

from contextlib import asynccontextmanager
from typing import Any
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import close_pool, get_db_cursor
from app.routers import admin, auth, catalog, movies, ratings, recommendations, watchlists


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    close_pool()


app = FastAPI(
    title="Movie Recommendation System (MRS) API",
    description="CSE 412 Phase 3 REST API backed by PostgreSQL (9-table Phase 2 relational schema).",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(movies.router)
app.include_router(catalog.router)
app.include_router(watchlists.router)
app.include_router(ratings.router)
app.include_router(recommendations.router)
app.include_router(admin.router)


@app.get("/api/health", tags=["System"])
def health_check() -> dict[str, Any]:
    """Verify API availability and live PostgreSQL connectivity."""
    with get_db_cursor() as cur:
        cur.execute("SELECT current_database() AS db, version() AS pg_version")
        info = dict(cur.fetchone())
    return {
        "status": "ok",
        "database": info["db"],
        "postgres_version": info["pg_version"].split(",")[0],
    }
