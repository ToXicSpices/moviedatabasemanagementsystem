"""Authentication and user profile endpoints."""

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status

from app.db import get_db_cursor
from app.dependencies import get_current_user
from app.schemas import LoginRequest, ProfileUpdateRequest, RegisterRequest
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _serialize_user(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "user_id": row["user_id"],
        "name": row["name"],
        "email": row["email"],
        "date_joined": row["date_joined"].isoformat() if row.get("date_joined") else None,
        "role": row["role"],
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest) -> dict[str, Any]:
    password_hash = hash_password(payload.password)
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO app_user (name, email, password_hash, role)
            VALUES (%s, %s, %s, 'user')
            RETURNING user_id, name, email, date_joined, role
            """,
            (payload.name, payload.email, password_hash),
        )
        user = dict(cur.fetchone())

    token = create_access_token(user["user_id"], user["role"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.post("/login")
def login(payload: LoginRequest) -> dict[str, Any]:
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT user_id, name, email, password_hash, date_joined, role
            FROM app_user
            WHERE LOWER(email) = LOWER(%s)
            """,
            (payload.email,),
        )
        row = cur.fetchone()

    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    user = dict(row)
    token = create_access_token(user["user_id"], user["role"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.get("/me")
def get_me(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    user_id = current_user["user_id"]
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM watchlist WHERE user_id = %s) AS watchlist_count,
                (SELECT COUNT(*) FROM rating WHERE user_id = %s) AS rating_count,
                (
                    SELECT COUNT(DISTINCT wm.movie_id)
                    FROM watchlist_movie wm
                    JOIN watchlist w ON w.watchlist_id = wm.watchlist_id
                    WHERE w.user_id = %s AND wm.status = 'watched'
                ) AS watched_count,
                (
                    SELECT COUNT(DISTINCT wm.movie_id)
                    FROM watchlist_movie wm
                    JOIN watchlist w ON w.watchlist_id = wm.watchlist_id
                    WHERE w.user_id = %s AND wm.status = 'planned'
                ) AS planned_count
            """,
            (user_id, user_id, user_id, user_id),
        )
        stats = dict(cur.fetchone())

    return {
        **_serialize_user(current_user),
        "stats": stats,
    }


@router.put("/me")
def update_me(
    payload: ProfileUpdateRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    user_id = current_user["user_id"]
    with get_db_cursor(commit=True) as cur:
        if payload.new_password:
            cur.execute(
                """
                UPDATE app_user
                SET name = %s, email = %s, password_hash = %s
                WHERE user_id = %s
                RETURNING user_id, name, email, date_joined, role
                """,
                (payload.name, payload.email, hash_password(payload.new_password), user_id),
            )
        else:
            cur.execute(
                """
                UPDATE app_user
                SET name = %s, email = %s
                WHERE user_id = %s
                RETURNING user_id, name, email, date_joined, role
                """,
                (payload.name, payload.email, user_id),
            )
        updated = dict(cur.fetchone())

    return {"user": _serialize_user(updated)}
