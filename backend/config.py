import os
from dotenv import load_dotenv

# Load env variables from backend directory or parent directory
basedir = os.path.abspath(os.path.dirname(__file__))
parentdir = os.path.abspath(os.path.join(basedir, ".."))

load_dotenv(os.path.join(basedir, ".env"), override=True)
load_dotenv(os.path.join(parentdir, ".env"), override=True)

class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "raze-secret-key-12345")
    
    # Retrieve DATABASE_URL and sanitize it for SQLAlchemy if using Postgres
    db_url = os.environ.get("DATABASE_URL")
    if db_url:
        # SQLAlchemy 1.4+ removed support for "postgres://", requires "postgresql://"
        if db_url.startswith("postgres://"):
            db_url = db_url.replace("postgres://", "postgresql://", 1)
    else:
        # Default fallback to SQLite in backend folder for simple local running
        db_url = f"sqlite:///{os.path.join(basedir, 'raze.db')}"
        
    SQLALCHEMY_DATABASE_URI = db_url
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # OpenAI key
    OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")
    
    # Google OAuth
    GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
    GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")
    
    # JWT expiration time (in seconds)
    JWT_EXPIRATION = int(os.environ.get("JWT_EXPIRATION", 86400))  # 24 hours
