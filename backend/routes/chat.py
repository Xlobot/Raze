import json
import time
from flask import Blueprint, request, jsonify, g, Response
from backend.models import db, ChatSession, Message
from backend.routes.auth import login_required
from backend.config import Config
from openai import OpenAI

chat_bp = Blueprint("chat", __name__)

@chat_bp.route("/api/chat/sessions", methods=["GET"])
@login_required
def get_sessions():
    sessions = ChatSession.query.filter_by(user_id=g.user_id).order_by(ChatSession.created_at.desc()).all()
    return jsonify([session.to_dict() for session in sessions]), 200

@chat_bp.route("/api/chat/sessions", methods=["POST"])
@login_required
def create_session():
    data = request.get_json() or {}
    title = data.get("title", "New Conversation")
    
    session = ChatSession(user_id=g.user_id, title=title)
    db.session.add(session)
    db.session.commit()
    
    return jsonify(session.to_dict()), 201

@chat_bp.route("/api/chat/sessions/<session_id>", methods=["DELETE"])
@login_required
def delete_session(session_id):
    session = ChatSession.query.filter_by(id=session_id, user_id=g.user_id).first()
    if not session:
        return jsonify({"error": "Conversation not found"}), 404
        
    db.session.delete(session)
    db.session.commit()
    return jsonify({"success": True}), 200

@chat_bp.route("/api/chat/sessions/<session_id>/messages", methods=["GET"])
@login_required
def get_messages(session_id):
    session = ChatSession.query.filter_by(id=session_id, user_id=g.user_id).first()
    if not session:
        return jsonify({"error": "Conversation not found"}), 404
        
    messages = Message.query.filter_by(session_id=session_id).order_by(Message.created_at.asc()).all()
    return jsonify([msg.to_dict() for msg in messages]), 200

@chat_bp.route("/api/chat/stream", methods=["POST"])
@login_required
def stream_chat():
    data = request.get_json() or {}
    session_id = data.get("session_id")
    prompt = data.get("prompt")
    
    if not prompt or not prompt.strip():
        return jsonify({"error": "Prompt is required"}), 400
        
    # Find or create session
    if not session_id:
        session = ChatSession(user_id=g.user_id, title="New Conversation")
        db.session.add(session)
        db.session.commit()
        session_id = session.id
    else:
        session = ChatSession.query.filter_by(id=session_id, user_id=g.user_id).first()
        if not session:
            return jsonify({"error": "Conversation not found"}), 404

    # Save User message
    user_msg = Message(session_id=session_id, role="user", content=prompt)
    db.session.add(user_msg)
    
    # Auto-generate title if it's default
    if session.title == "New Conversation":
        # clean prompt to make a short title
        clean_title = prompt.strip().replace("\n", " ")
        if len(clean_title) > 35:
            clean_title = clean_title[:32] + "..."
        session.title = clean_title
        
    db.session.commit()
    
    # Retrieve chat history for OpenAI context
    history_messages = Message.query.filter_by(session_id=session_id).order_by(Message.created_at.asc()).all()
    messages_payload = []
    
    # Add a helpful system message
    messages_payload.append({
        "role": "system",
        "content": f"You are Raze, a highly advanced conversational AI assistant. The user's name is {g.user.name}."
    })
    
    # Add actual conversation context (excluding the user's latest prompt since we'll append it)
    for msg in history_messages:
        messages_payload.append({
            "role": msg.role,
            "content": msg.content
        })

    # Extract details locally to prevent DetachedInstanceError when generator runs
    session_title = session.title
    user_name = g.user.name
    from flask import current_app
    app = current_app._get_current_object()

    def generate():
        assistant_content = ""
        openai_api_key = Config.OPENAI_API_KEY
        
        # We check if we have a valid key (not placeholder and not empty)
        has_real_key = openai_api_key and not openai_api_key.startswith("your-") and not openai_api_key.startswith("sk-xxxx")
        
        if has_real_key:
            try:
                client = OpenAI(api_key=openai_api_key)
                stream = client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=messages_payload,
                    stream=True
                )
                
                # yield initial metadata
                yield f"data: {json.dumps({'session_id': session_id, 'title': session_title})}\n\n"
                
                for chunk in stream:
                    content = chunk.choices[0].delta.content
                    if content:
                        assistant_content += content
                        yield f"data: {json.dumps({'content': content})}\n\n"
                        
            except Exception as e:
                # If OpenAI errors out, stream the error description
                error_msg = f"\n\n*(Error encountered with OpenAI API: {str(e)}. Falling back to local Raze response simulation)*\n\n"
                assistant_content += error_msg
                yield f"data: {json.dumps({'content': error_msg})}\n\n"
                
                # continue with mock responses in the same session stream
                mock_text = generate_mock_reply(prompt)
                for char_chunk in chunk_string(mock_text, 8):
                    assistant_content += char_chunk
                    yield f"data: {json.dumps({'content': char_chunk})}\n\n"
                    time.sleep(0.04)
        else:
            # Local high fidelity mock response simulation (SSE text-typewriter stream)
            yield f"data: {json.dumps({'session_id': session_id, 'title': session_title})}\n\n"
            
            welcome = f"Hello {user_name}! I am Raze, your conversational AI assistant. "
            yield f"data: {json.dumps({'content': welcome})}\n\n"
            assistant_content += welcome
            time.sleep(0.1)
            
            mock_text = generate_mock_reply(prompt)
            for char_chunk in chunk_string(mock_text, 10):
                assistant_content += char_chunk
                yield f"data: {json.dumps({'content': char_chunk})}\n\n"
                time.sleep(0.02)
                
        # Save complete Assistant message to DB (using new connection context to prevent threading/session issues in generators)
        # We need to write this inside the app context
        with app.app_context():
            db.session.add(Message(session_id=session_id, role="assistant", content=assistant_content))
            db.session.commit()
            
        yield f"data: [DONE]\n\n"

    return Response(generate(), mimetype="text/event-stream")

def chunk_string(string, length):
    return [string[i:i+length] for i in range(0, len(string), length)]

def generate_mock_reply(prompt):
    p_lower = prompt.lower()
    
    if "help" in p_lower or "capabilities" in p_lower:
        return (
            "I can help you build websites, write high-performance backend servers, "
            "explain complicated AI architectures, configure AWS cloud pipelines, "
            "or simply engage in a pleasant chat! What are you working on right now?"
        )
    elif "oauth" in p_lower or "google" in p_lower:
        return (
            "Google OAuth sign-in allows secure, zero-password login. "
            "In this Raze app, the frontend sends an ID token (JWT) verified by Google to the backend "
            "which validates claims and establishes a secure JWT-based session token. Let me know if you "
            "want to review the authentication blueprints!"
        )
    elif "aws" in p_lower or "pipeline" in p_lower or "deploy" in p_lower:
        return (
            "This Raze stack is prepared for AWS in multiple ways:\n"
            "1. **Dockerized Environment**: The project has Dockerfiles for instant image generation.\n"
            "2. **CI/CD Actions Pipeline**: Located in `.github/workflows/deploy-aws.yml` which handles AWS ECR pushes and ECS rolling deployments.\n"
            "3. **RDS Database Integration**: The backend automatically adjusts configuration variables to support AWS PostgreSQL clusters."
        )
    else:
        return (
            "That's an interesting question! Since Raze is configured in development mock mode, "
            "I'm using local logic. If you register an `OPENAI_API_KEY` in the `.env` file, I'll "
            "start using advanced GPT models to generate dynamically creative responses.\n\n"
            f"Regarding your query: *\"{prompt}\"* — I suggest inspecting the project files to see how clean the codebase structure is, particularly our interactive CSS transitions!"
        )
