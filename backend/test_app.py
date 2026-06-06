import os
import sys
import unittest
import json
import jwt

# Add parent directory to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.app import create_app
from backend.models import db, User, ChatSession, Message
from backend.config import Config

class RazeTestCase(unittest.TestCase):
    def setUp(self):
        # Override config variables for testing
        Config.SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
        Config.SECRET_KEY = "test-secret-key"
        Config.JWT_EXPIRATION = 3600
        
        self.app = create_app()
        self.client = self.app.test_client()
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def test_health_check(self):
        """Test the root endpoint status check"""
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertEqual(data["status"], "online")
        self.assertEqual(data["name"], "Raze Conversational AI API")

    def test_mock_authentication(self):
        """Test authentication flow using mock credential tokens"""
        response = self.client.post(
            "/api/auth/google",
            data=json.dumps({
                "credential": "mock_guest",
                "email": "testguest@raze-chatbot.ai",
                "name": "Raze Test Guest"
            }),
            content_type="application/json"
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertIn("token", data)
        self.assertEqual(data["user"]["email"], "testguest@raze-chatbot.ai")
        self.assertEqual(data["user"]["name"], "Raze Test Guest")
        
        # Verify JWT structure
        token = data["token"]
        payload = jwt.decode(token, "test-secret-key", algorithms=["HS256"])
        self.assertEqual(payload["email"], "testguest@raze-chatbot.ai")

    def test_chat_session_lifecycle(self):
        """Test auth validation, creating sessions, fetching session lists and deletion"""
        # 1. Login to get token
        login_res = self.client.post(
            "/api/auth/google",
            data=json.dumps({"credential": "mock_user1"}),
            content_type="application/json"
        )
        token = json.loads(login_res.data)["token"]
        headers = {"Authorization": f"Bearer {token}"}
        
        # 2. Check get_me endpoint
        me_res = self.client.get("/api/auth/me", headers=headers)
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(json.loads(me_res.data)["user"]["email"], "user1@raze-chatbot.ai")
        
        # 3. Create chat session
        create_res = self.client.post(
            "/api/chat/sessions",
            data=json.dumps({"title": "Design patterns query"}),
            headers=headers,
            content_type="application/json"
        )
        self.assertEqual(create_res.status_code, 201)
        session_id = json.loads(create_res.data)["id"]
        
        # 4. Get session listing
        list_res = self.client.get("/api/chat/sessions", headers=headers)
        self.assertEqual(list_res.status_code, 200)
        sessions_list = json.loads(list_res.data)
        self.assertEqual(len(sessions_list), 1)
        self.assertEqual(sessions_list[0]["title"], "Design patterns query")
        
        # 5. Delete session
        del_res = self.client.delete(f"/api/chat/sessions/{session_id}", headers=headers)
        self.assertEqual(del_res.status_code, 200)
        
        # 6. Verify empty list
        empty_res = self.client.get("/api/chat/sessions", headers=headers)
        self.assertEqual(len(json.loads(empty_res.data)), 0)

if __name__ == "__main__":
    unittest.main()
