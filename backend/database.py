"""
DATABASE CONFIGURATION
======================
Sets up the database connection using SQLAlchemy.
WHY SQLite? It's file-based, no server needed - perfect for development
and demonstration. In production, you'd swap to PostgreSQL.

WHY SQLAlchemy ORM? It lets us write Python classes instead of raw SQL,
making the code more readable and less error-prone.
"""

from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# SQLite database file - will be created automatically
# WHY check_same_thread=False? SQLite allows only one thread by default,
# but FastAPI uses multiple threads, so we disable this check
DATABASE_URL = "sqlite:///./ecommerce.db"

engine = create_engine(
    DATABASE_URL, 
    connect_args={"check_same_thread": False}
)

# WHY sessionmaker? It creates a factory for database sessions.
# Each request gets its own session, which is closed when done.
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# WHY Base? It's the base class all our models inherit from.
# It gives SQLAlchemy the info it needs to create/manage tables.
Base = declarative_base()


def get_db():
    """
    Dependency that provides a database session per request.
    WHY generator? FastAPI's dependency injection system uses generators
    to ensure the session is properly closed after each request.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
