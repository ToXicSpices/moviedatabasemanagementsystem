"""PostgreSQL connection pooling and database helper utilities."""

from contextlib import contextmanager
from typing import Generator
from fastapi import HTTPException, status
import psycopg2
from psycopg2 import errors as pg_errors
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool

from app.config import settings

_pool: ThreadedConnectionPool | None = None


def init_pool() -> ThreadedConnectionPool:
    global _pool
    if _pool is None:
        _pool = ThreadedConnectionPool(
            minconn=1,
            maxconn=10,
            dsn=settings.database_url,
        )
    return _pool


def close_pool() -> None:
    global _pool
    if _pool is not None:
        _pool.closeall()
        _pool = None


def _translate_pg_error(exc: psycopg2.Error) -> HTTPException:
    """Convert PostgreSQL constraint violations into clean HTTP responses."""
    if isinstance(exc, pg_errors.UniqueViolation):
        constraint = getattr(exc.diag, "constraint_name", "") or ""
        if "email" in constraint:
            return HTTPException(status_code=409, detail="An account with this email already exists.")
        if "genre_name" in constraint:
            return HTTPException(status_code=409, detail="A genre with this name already exists.")
        if "watchlist_user_id_name" in constraint:
            return HTTPException(status_code=409, detail="You already have a watchlist with this name.")
        if "watchlist_movie_pkey" in constraint:
            return HTTPException(status_code=409, detail="This movie is already in the selected watchlist.")
        return HTTPException(status_code=409, detail="A duplicate record already exists.")

    if isinstance(exc, pg_errors.ForeignKeyViolation):
        return HTTPException(status_code=400, detail="Referenced record does not exist.")

    if isinstance(exc, pg_errors.CheckViolation):
        constraint = getattr(exc.diag, "constraint_name", "") or ""
        if "release_year" in constraint:
            return HTTPException(status_code=400, detail="Release year must be between 1888 and 2100.")
        if "runtime" in constraint:
            return HTTPException(status_code=400, detail="Runtime must be greater than 0 minutes.")
        if "rating_value" in constraint:
            return HTTPException(status_code=400, detail="Rating must be between 1.0 and 10.0.")
        if "status" in constraint:
            return HTTPException(status_code=400, detail="Status must be 'planned' or 'watched'.")
        if "role" in constraint:
            return HTTPException(status_code=400, detail="Role must be 'user' or 'admin'.")
        return HTTPException(status_code=400, detail="Input violates a database validation constraint.")

    if isinstance(exc, pg_errors.OperationalError):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection error. Verify PostgreSQL is running and DATABASE_URL is configured.",
        )

    return HTTPException(status_code=500, detail="An unexpected database error occurred.")


@contextmanager
def get_db_cursor(commit: bool = False) -> Generator[RealDictCursor, None, None]:
    """Yield a RealDictCursor backed by the PostgreSQL connection pool."""
    try:
        pool = init_pool()
        conn = pool.getconn()
    except psycopg2.Error as exc:
        raise _translate_pg_error(exc) from exc

    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            yield cur
        if commit:
            conn.commit()
    except HTTPException:
        conn.rollback()
        raise
    except psycopg2.Error as exc:
        conn.rollback()
        raise _translate_pg_error(exc) from exc
    except Exception:
        conn.rollback()
        raise
    finally:
        if _pool is not None:
            _pool.putconn(conn)
