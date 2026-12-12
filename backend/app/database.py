"""SQLAlchemy database configuration, session management, and safe migrations."""

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import DATABASE_URL


def create_db_engine(url: str = DATABASE_URL):
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    eng = create_engine(url, connect_args=connect_args, future=True)
    if url.startswith("sqlite"):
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


def _ensure_column(conn, table: str, column: str, ddl_type: str):
    rows = conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
    existing = {row[1] for row in rows}
    if column not in existing:
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl_type}"))


def init_db(target_engine=None):
    """Create all database tables and apply non-destructive schema migrations."""
    from app import models  # noqa: F401

    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)

    with eng.begin() as conn:
        _ensure_column(conn, "execution_events", "branch_id", "VARCHAR(64) DEFAULT 'main' NOT NULL")
        _ensure_column(conn, "investigation_results", "investigation_mode", "VARCHAR(64) DEFAULT 'DETERMINISTIC_RULES_ONLY' NOT NULL")
        _ensure_column(conn, "investigation_results", "evidence_strength", "VARCHAR(32) DEFAULT 'MODERATE' NOT NULL")
        _ensure_column(conn, "investigation_results", "evidence_strength_criteria", "JSON DEFAULT '[]' NOT NULL")
        _ensure_column(conn, "investigation_results", "supporting_event_ids", "JSON DEFAULT '[]' NOT NULL")
        _ensure_column(conn, "investigation_results", "alternative_explanations", "JSON DEFAULT '[]' NOT NULL")
        _ensure_column(conn, "investigation_results", "missing_evidence", "JSON DEFAULT '[]' NOT NULL")
        _ensure_column(conn, "pattern_records", "first_observed_at", "DATETIME")
        _ensure_column(conn, "pattern_records", "most_recent_at", "DATETIME")
