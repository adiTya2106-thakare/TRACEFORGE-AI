"""SQLAlchemy database configuration, session management, and cross-DB migrations."""

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import DATABASE_URL


def create_db_engine(url: str = DATABASE_URL):
    is_sqlite = url.startswith("sqlite")
    kwargs: dict = {"future": True}
    if is_sqlite:
        kwargs["connect_args"] = {"check_same_thread": False}
    else:
        kwargs["pool_pre_ping"] = True
        kwargs["pool_size"] = 5
        kwargs["max_overflow"] = 10

    eng = create_engine(url, **kwargs)
    if is_sqlite:
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return eng


engine = create_db_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def get_db():
    """Yield a database session with safe cleanup."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_column(conn, dialect_name: str, table: str, column: str, sqlite_ddl: str, pg_ddl: str):
    existing = {col["name"] for col in inspect(conn).get_columns(table)}
    if column not in existing:
        ddl = pg_ddl if dialect_name.startswith("postgresql") else sqlite_ddl
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))


def init_db(target_engine=None):
    """Create all database tables and apply non-destructive schema migrations (SQLite & PostgreSQL)."""
    from app import models  # noqa: F401

    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    dialect_name = eng.dialect.name

    with eng.begin() as conn:
        _ensure_column(
            conn, dialect_name, "execution_events", "branch_id",
            "VARCHAR(64) DEFAULT 'main' NOT NULL",
            "VARCHAR(64) DEFAULT 'main' NOT NULL",
        )
        _ensure_column(
            conn, dialect_name, "investigation_results", "investigation_mode",
            "VARCHAR(64) DEFAULT 'DETERMINISTIC_RULES_ONLY' NOT NULL",
            "VARCHAR(64) DEFAULT 'DETERMINISTIC_RULES_ONLY' NOT NULL",
        )
        _ensure_column(
            conn, dialect_name, "investigation_results", "evidence_strength",
            "VARCHAR(32) DEFAULT 'MODERATE' NOT NULL",
            "VARCHAR(32) DEFAULT 'MODERATE' NOT NULL",
        )
        _ensure_column(
            conn, dialect_name, "investigation_results", "evidence_strength_criteria",
            "JSON DEFAULT '[]' NOT NULL",
            "JSON DEFAULT '[]'::json NOT NULL",
        )
        _ensure_column(
            conn, dialect_name, "investigation_results", "supporting_event_ids",
            "JSON DEFAULT '[]' NOT NULL",
            "JSON DEFAULT '[]'::json NOT NULL",
        )
        _ensure_column(
            conn, dialect_name, "investigation_results", "alternative_explanations",
            "JSON DEFAULT '[]' NOT NULL",
            "JSON DEFAULT '[]'::json NOT NULL",
        )
        _ensure_column(
            conn, dialect_name, "investigation_results", "missing_evidence",
            "JSON DEFAULT '[]' NOT NULL",
            "JSON DEFAULT '[]'::json NOT NULL",
        )
        _ensure_column(
            conn, dialect_name, "pattern_records", "first_observed_at",
            "DATETIME",
            "TIMESTAMP",
        )
        _ensure_column(
            conn, dialect_name, "pattern_records", "most_recent_at",
            "DATETIME",
            "TIMESTAMP",
        )
