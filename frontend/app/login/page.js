"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Initialize Google Sign-In script
  useEffect(() => {
    // Check if user is already logged in
    const token = localStorage.getItem("raze_token");
    if (token) {
      router.push("/");
      return;
    }

    const loadGoogleScript = () => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = initializeGoogleSignIn;
      document.head.appendChild(script);
    };

    const initializeGoogleSignIn = () => {
      if (!window.google) return;

      const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
      
      // Only initialize if Google Client ID is configured, otherwise fallback to demo mode
      if (clientId) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleGoogleCredentialResponse,
        });

        window.google.accounts.id.renderButton(
          document.getElementById("googleBtnContainer"),
          { 
            theme: "dark", 
            size: "large", 
            width: "360",
            text: "signin_with",
            shape: "rectangular"
          }
        );
      }
    };

    loadGoogleScript();
  }, [router]);

  const handleGoogleCredentialResponse = async (response) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to authenticate with Google");
      
      localStorage.setItem("raze_token", data.token);
      localStorage.setItem("raze_user", JSON.stringify(data.user));
      router.push("/");
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleDemoLogin = async (mockId) => {
    setLoading(true);
    setError("");
    try {
      const mockCredential = `mock_${mockId}`;
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          credential: mockCredential,
          email: `${mockId}@raze-chatbot.ai`,
          name: `Raze Demo ${mockId.charAt(0).toUpperCase() + mockId.slice(1)}`,
          picture: `https://images.unsplash.com/photo-${mockId === 'admin' ? '1570295999919-56ceb5ecca61' : '1535713875002-d1d0cf377fde'}?auto=format&fit=crop&w=150&h=150&q=80`
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to initiate demo login");

      localStorage.setItem("raze_token", data.token);
      localStorage.setItem("raze_user", JSON.stringify(data.user));
      router.push("/");
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="bg-blob-1"></div>
      <div className="bg-blob-2"></div>
      
      <div className="auth-card fade-in">
        <div className="logo-container">
          <span className="logo-icon">⚡</span>
        </div>
        
        <h1 className="auth-title">Raze Chatbot</h1>
        <p className="auth-subtitle">Welcome back. Authenticate to begin secure session generation.</p>
        
        {error && (
          <div style={{
            background: "rgba(239, 68, 68, 0.1)",
            border: "1px solid rgba(239, 68, 68, 0.2)",
            color: "#ef4444",
            padding: "12px",
            borderRadius: "8px",
            fontSize: "14px",
            marginBottom: "24px"
          }}>
            {error}
          </div>
        )}

        {/* Google OAuth Button Container */}
        <div id="googleBtnContainer" style={{ 
          display: "flex", 
          justifyContent: "center",
          marginBottom: "16px",
          minHeight: "44px"
        }}>
          {/* This will be rendered by Google's client SDK if CLIENT_ID is present */}
        </div>

        {/* Fallback/Demo Authentication Buttons */}
        <button 
          onClick={() => handleDemoLogin("guest")} 
          disabled={loading}
          className="btn-demo"
        >
          {loading ? "Authenticating..." : "Launch Quick Demo Session"}
        </button>

        <button 
          onClick={() => handleDemoLogin("admin")} 
          disabled={loading}
          className="btn-google"
          style={{ marginTop: "12px", border: "1px solid var(--border-color)", background: "transparent" }}
        >
          Simulate Admin Account login
        </button>
        
        <div className="auth-footer">
          <p>Powered by Next.js, Python Flask and PostgreSQL.</p>
        </div>
      </div>
    </div>
  );
}
