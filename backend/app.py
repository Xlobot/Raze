import os
import sys
from flask import Flask, jsonify
from flask_cors import CORS

# Add parent directory to sys.path to enable 'backend.*' imports from anywhere
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.config import Config
from backend.models import db
from backend.routes.auth import auth_bp
from backend.routes.chat import chat_bp

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    
    # Enable CORS for all routes to allow frontend calls
    CORS(app, resources={r"/api/*": {"origins": "*"}})
    
    db.init_app(app)
    
    # Register endpoints blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(chat_bp)
    
    @app.route("/")
    def index():
        return jsonify({
            "status": "online",
            "name": "Raze Conversational AI API",
            "version": "1.0.0",
            "database": "PostgreSQL" if "postgresql" in app.config["SQLALCHEMY_DATABASE_URI"] else "SQLite (Local Fallback)",
            "openai_connected": bool(app.config["OPENAI_API_KEY"] and not app.config["OPENAI_API_KEY"].startswith("your-"))
        })
        
    # Auto-create SQLite database tables if they do not exist
    with app.app_context():
        try:
            db.create_all()
        except Exception as e:
            app.logger.error(f"Error creating database tables: {e}")
            
    return app

if __name__ == "__main__":
    app = create_app()
    # Read port from environment (AWS Elastic Beanstalk / ECS standardizes PORT)
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)
