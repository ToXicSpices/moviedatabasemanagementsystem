"""Initialize and seed the PostgreSQL database using database/setup_and_seed.sql."""

from pathlib import Path
import sys
import psycopg2

from app.config import settings


def main() -> int:
    sql_path = Path(__file__).resolve().parent.parent / "database" / "setup_and_seed.sql"
    if not sql_path.exists():
        print(f"ERROR: SQL script not found at {sql_path}", file=sys.stderr)
        return 1

    sql_text = sql_path.read_text(encoding="utf-8")
    print(f"Connecting to PostgreSQL using DATABASE_URL...")
    conn = psycopg2.connect(settings.database_url)
    try:
        conn.autocommit = False
        with conn.cursor() as cur:
            cur.execute(sql_text)
            rows = cur.fetchall()
        conn.commit()
        print("\nDatabase initialized and seeded successfully!\n")
        print(f"{'Table':<20} {'Rows':>6}")
        print("-" * 28)
        for table_name, row_count in rows:
            print(f"{table_name:<20} {row_count:>6}")
        return 0
    except Exception as exc:
        conn.rollback()
        print(f"ERROR initializing database: {exc}", file=sys.stderr)
        return 1
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
