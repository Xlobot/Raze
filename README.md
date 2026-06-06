# Raze | Full-Stack Conversational AI Chatbot

Raze is a high-performance, visually stunning full-stack Conversational AI Chatbot. It features a security-first backend architecture utilizing token-based verification (Google OAuth & JWT), PostgreSQL database integration, and real-time streaming response completion (OpenAI APIs).

## 🚀 Key Features
* **Modern React Dashboard**: Built on Next.js with collapsable navigation history sidebars and responsive layouts.
* **Aesthetic design**: Styled from scratch using CSS variables, custom font sheets, glassmorphic layout cards, scroll animations, and subtle typing indicators.
* **Secure Sessions**: Authentication using Google OAuth identity validation and local JSON Web Token (JWT) session signatures.
* **Server-Sent Events (SSE)**: Streams text tokens from the API to the client panel character-by-character for instant conversational feedback.
* **Mock-Fallback Architecture**: Runs out-of-the-box in development mode if Google credentials or OpenAI API keys are not configured.
* **AWS Cloud-Ready**: Container configuration Dockerfiles, docker-compose mappings, and automated GitHub Actions deployment pipelines targeting AWS Elastic Container Registry (ECR) and AWS ECS Fargate clusters.

---

## 🛠️ Tech Stack
* **Frontend**: Next.js 14 (React.js), Vanilla CSS Variables (Design tokens, glassmorphism, slide keyframes)
* **Backend**: Python 3.12, Flask REST API, Flask-SQLAlchemy (PostgreSQL / SQLite Database layer), PyJWT (JWT Auth)
* **AI Engine**: OpenAI API SDK (SSE token stream forwarding)
* **DevOps**: Docker, Docker Compose, GitHub Actions, AWS ECS Fargate, AWS ECR

---

## 🏗️ Architecture Design

```mermaid
graph TD
    Client[Next.js React Frontend] <-->|HTTP / Server-Sent Events| Flask[Flask Backend API]
    Flask <-->|SQLAlchemy| DB[(PostgreSQL Database)]
    Flask <-->|HTTPS| OpenAI[OpenAI API]
    Client <-->|OAuth Flow| GoogleAuth[Google Identity / OAuth Provider]
```

---

## ⚙️ Quick Start Guide

### Option 1: Docker Compose (Recommended)
You can run the entire stack (Next.js, Flask, PostgreSQL) with a single command:
```bash
docker-compose up --build
```
Once initialized, visit:
* Frontend interface: `http://localhost:3000`
* Backend api status: `http://localhost:5000`

---

### Option 2: Local Manual Launch

#### Prerequisites
* Node.js v20+
* Python v3.12+

#### 1. Setup Backend (Flask)
1. Navigate to the backend folder:
   ```bash
   cd backend
   ```
2. Create and activate a python virtual environment:
   ```bash
   python -m venv .venv
   # Windows
   .venv\Scripts\activate
   # macOS/Linux
   source .venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the Flask application server:
   ```bash
   python app.py
   ```
   The server will start on `http://127.0.0.1:5000`. It automatically creates a local SQLite database file `backend/raze.db` on first boot.

#### 2. Setup Frontend (Next.js)
1. Open a new terminal and navigate to the frontend folder:
   ```bash
   cd frontend
   ```
2. Install npm packages:
   ```bash
   npm install
   ```
3. Boot the Next.js development server:
   ```bash
   npm run dev
   ```
   The client interface will start on `http://localhost:3000`.

---

## 🧬 Environment Variables
Copy `.env.example` to `.env` in the root folder. The following keys can be customized:
* `DATABASE_URL`: PostgreSQL connection string (defaults to SQLite if blank).
* `OPENAI_API_KEY`: Required for live GPT queries (defaults to local typewriter simulator if blank).
* `GOOGLE_CLIENT_ID`: Required to enable real Google OAuth button logins (defaults to simulated Guest/Admin logins if blank).

---

## ☁️ AWS Cloud Pipeline (DevOps)
The project is configured for automated CI/CD pipelines under `.github/workflows/deploy-aws.yml`.

### Pipeline Execution
1. **Triggers**: Executes on push to the `main` branch.
2. **Build Stage**: Compiles and creates secure Docker images using `/frontend/Dockerfile` and `/backend/Dockerfile`.
3. **Registry Push**: Authenticates with AWS and pushes images to **AWS Elastic Container Registry (ECR)**.
4. **Deploy Stage**: Pulls new images into task definitions and performs a rolling update to **AWS Elastic Container Service (ECS)** Fargate.
