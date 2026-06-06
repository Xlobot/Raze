"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";

export default function ChatPage() {
  const router = useRouter();
  
  // Auth state
  const [user, setUser] = useState(null);
  const [token, setToken] = useState("");
  
  // Chat state
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [streamingMessage, setStreamingMessage] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  
  // Layout state
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarLoading, setIsSidebarLoading] = useState(true);
  
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Authenticate user
  useEffect(() => {
    const storedToken = localStorage.getItem("raze_token");
    const storedUser = localStorage.getItem("raze_user");
    
    if (!storedToken || !storedUser) {
      router.push("/login");
      return;
    }
    
    setToken(storedToken);
    setUser(JSON.parse(storedUser));
  }, [router]);

  // Load chat sessions once authenticated
  useEffect(() => {
    if (!token) return;
    
    const fetchSessions = async () => {
      try {
        const res = await fetch("/api/chat/sessions", {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status === 401) {
          handleLogout();
          return;
        }
        const data = await res.json();
        setSessions(data || []);
      } catch (err) {
        console.error("Failed to load sessions:", err);
      } finally {
        setIsSidebarLoading(false);
      }
    };
    
    fetchSessions();
  }, [token]);

  // Auto-scroll messages list to the bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingMessage]);

  // Auto-resize textarea heights
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight - 12}px`;
    }
  }, [inputValue]);

  const handleLogout = () => {
    localStorage.removeItem("raze_token");
    localStorage.removeItem("raze_user");
    router.push("/login");
  };

  const selectSession = async (sessionId) => {
    setActiveSessionId(sessionId);
    setStreamingMessage("");
    setMessages([]);
    setSidebarOpen(false);
    
    try {
      const res = await fetch(`/api/chat/sessions/${sessionId}/messages`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data || []);
      }
    } catch (err) {
      console.error("Failed to load messages:", err);
    }
  };

  const startNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setStreamingMessage("");
    setSidebarOpen(false);
    if (textareaRef.current) textareaRef.current.focus();
  };

  const deleteSession = async (e, sessionId) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this conversation?")) return;
    
    try {
      const res = await fetch(`/api/chat/sessions/${sessionId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (res.ok) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        if (activeSessionId === sessionId) {
          startNewChat();
        }
      }
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if (!inputValue.trim() || isGenerating) return;
    
    const promptText = inputValue;
    setInputValue("");
    setIsGenerating(true);
    
    // Add user message immediately
    const tempUserMsg = { id: Date.now(), role: "user", content: promptText };
    setMessages(prev => [...prev, tempUserMsg]);
    
    try {
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          session_id: activeSessionId,
          prompt: promptText
        })
      });
      
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to establish chat stream");
      }
      
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let streamBuffer = "";
      let fullContent = "";
      
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        
        streamBuffer += decoder.decode(value, { stream: true });
        const lines = streamBuffer.split("\n\n");
        
        // Save the last partial line back to buffer
        streamBuffer = lines.pop() || "";
        
        for (const line of lines) {
          const cleanLine = line.trim();
          if (!cleanLine || !cleanLine.startsWith("data: ")) continue;
          
          const payloadStr = cleanLine.substring(6);
          if (payloadStr === "[DONE]") {
            break;
          }
          
          try {
            const payload = JSON.parse(payloadStr);
            
            // Handle metadata response
            if (payload.session_id) {
              const sid = payload.session_id;
              if (activeSessionId === null) {
                setActiveSessionId(sid);
                // Prepend or add new session to list
                const newSession = { id: sid, title: payload.title };
                setSessions(prev => [newSession, ...prev]);
              } else {
                // Update session title in list if it changed
                setSessions(prev => prev.map(s => s.id === sid ? { ...s, title: payload.title } : s));
              }
            } 
            // Handle content token streaming
            else if (payload.content) {
              fullContent += payload.content;
              setStreamingMessage(fullContent);
            }
          } catch (e) {
            console.error("Error parsing stream token", e, payloadStr);
          }
        }
      }
      
      // Save assistant message to messages list
      setMessages(prev => [...prev, { id: Date.now() + 1, role: "assistant", content: fullContent }]);
      setStreamingMessage("");
      
      // Refresh session history to sync titles
      const sessionsRes = await fetch("/api/chat/sessions", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (sessionsRes.ok) {
        const sessionsData = await sessionsRes.json();
        setSessions(sessionsData || []);
      }
      
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { 
        id: Date.now() + 1, 
        role: "assistant", 
        content: `⚠️ Error generating response: ${err.message}. Please verify backend connection.` 
      }]);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const loadQuickPrompt = (text) => {
    setInputValue(text);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  // Helper custom markdown parser for rendering bold, list tags, paragraphs and pre-formatted code blocks
  const parseMarkdown = (text) => {
    if (!text) return "";
    
    // Split by code blocks first
    const parts = text.split(/(```[\s\S]*?```)/g);
    
    return parts.map((part, idx) => {
      if (part.startsWith("```")) {
        const codeContent = part.substring(3, part.length - 3).replace(/^[a-zA-Z]+\n/, "");
        return (
          <pre key={idx}>
            <code>{codeContent}</code>
          </pre>
        );
      }
      
      // Parse paragraphs
      const lines = part.split("\n");
      let inList = false;
      let listItems = [];
      const contentElements = [];
      
      const renderText = (str) => {
        // Simple bold parsing **text**
        const boldParts = str.split(/(\*\*.*?\*\*)/g);
        return boldParts.map((bp, i) => {
          if (bp.startsWith("**") && bp.endsWith("**")) {
            return <strong key={i}>{bp.substring(2, bp.length - 2)}</strong>;
          }
          // Simple inline code parsing `code`
          const codeParts = bp.split(/(`.*?`)/g);
          return codeParts.map((cp, j) => {
            if (cp.startsWith("`") && cp.endsWith("`")) {
              return <code key={j}>{cp.substring(1, cp.length - 1)}</code>;
            }
            return cp;
          });
        });
      };

      lines.forEach((line, lineIdx) => {
        const trimmed = line.trim();
        
        // Bullet list item
        if (trimmed.startsWith("* ") || trimmed.startsWith("- ")) {
          inList = true;
          listItems.push(<li key={lineIdx}>{renderText(trimmed.substring(2))}</li>);
        } 
        // Numbered list item
        else if (/^\d+\.\s/.test(trimmed)) {
          inList = true;
          const contentStart = trimmed.indexOf(" ") + 1;
          listItems.push(<li key={lineIdx}>{renderText(trimmed.substring(contentStart))}</li>);
        }
        // Empty line or regular paragraph
        else {
          if (inList) {
            contentElements.push(<ul key={`list-${lineIdx}`}>{listItems}</ul>);
            listItems = [];
            inList = false;
          }
          if (trimmed) {
            contentElements.push(<p key={lineIdx}>{renderText(line)}</p>);
          }
        }
      });
      
      if (inList && listItems.length > 0) {
        contentElements.push(<ul key="list-final">{listItems}</ul>);
      }
      
      return <div key={idx}>{contentElements}</div>;
    });
  };

  if (!user) {
    return (
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        background: "var(--bg-primary)"
      }}>
        <div className="typing-indicator-container">
          <div className="typing-dot"></div>
          <div className="typing-dot"></div>
          <div className="typing-dot"></div>
        </div>
      </div>
    );
  }

  const activeSession = sessions.find(s => s.id === activeSessionId);

  return (
    <div className="chat-container">
      {/* Sidebar Navigation */}
      <div className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <span>⚡</span> Raze AI
          </div>
        </div>
        
        <button onClick={startNewChat} className="btn-new-chat">
          <svg fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15"></path>
          </svg>
          New conversation
        </button>
        
        <div className="sidebar-history">
          <div className="history-title">Chat history</div>
          
          {isSidebarLoading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "20px" }}>
              <div className="typing-indicator-container">
                <div className="typing-dot"></div>
                <div className="typing-dot"></div>
                <div className="typing-dot"></div>
              </div>
            </div>
          ) : sessions.length === 0 ? (
            <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "12px", textAlign: "center" }}>
              No chat logs found.
            </div>
          ) : (
            sessions.map(s => (
              <div 
                key={s.id}
                onClick={() => selectSession(s.id)}
                className={`session-item ${activeSessionId === s.id ? "active" : ""}`}
              >
                <div className="session-info">
                  <svg fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"></path>
                  </svg>
                  <span className="session-title-text">{s.title}</span>
                </div>
                <button 
                  onClick={(e) => deleteSession(e, s.id)}
                  className="btn-delete-session"
                  title="Delete conversation"
                >
                  <svg fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"></path>
                  </svg>
                </button>
              </div>
            ))
          )}
        </div>
        
        <div className="sidebar-footer">
          <div className="user-profile">
            <img src={user.picture} alt={user.name} className="user-avatar" />
            <div className="user-details">
              <span className="user-name">{user.name}</span>
              <span className="user-email">{user.email}</span>
            </div>
          </div>
          <button onClick={handleLogout} className="btn-logout" title="Sign Out">
            <svg fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"></path>
            </svg>
          </button>
        </div>
      </div>
      
      {/* Main Panel View */}
      <div className="main-view">
        <div className="navbar">
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="btn-sidebar-toggle"
            title="Toggle Sidebar"
          >
            <svg fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"></path>
            </svg>
          </button>
          
          <div className="navbar-chat-title">
            {activeSession ? activeSession.title : "Raze Chat"}
          </div>
          
          <div className="navbar-actions">
            {/* Status indicator */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--text-secondary)" }}>
              <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#10b981", display: "inline-block" }}></span>
              Secure Session
            </div>
          </div>
        </div>
        
        {/* Messages List Area */}
        <div className="messages-container">
          {messages.length === 0 && !streamingMessage ? (
            <div className="welcome-screen fade-in">
              <span className="welcome-icon">⚡</span>
              <h2 className="welcome-title">I am Raze</h2>
              <p className="welcome-desc">Your secure AI assistant powered by OpenAI. Ask about Google OAuth login, database states, and DevOps pipeline architectures.</p>
              
              <div className="quick-prompts-grid">
                <div 
                  onClick={() => loadQuickPrompt("Explain Google OAuth secure session flow.")}
                  className="quick-prompt-card"
                >
                  <div className="quick-prompt-title">Secure OAuth Architecture</div>
                  <div className="quick-prompt-desc">Learn how JWT and Google Identity bind services.</div>
                </div>
                <div 
                  onClick={() => loadQuickPrompt("How do I deploy this database stack to AWS ECS?")}
                  className="quick-prompt-card"
                >
                  <div className="quick-prompt-title">AWS Deployments</div>
                  <div className="quick-prompt-desc">Deploy Docker images to ECR and run services in ECS.</div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {messages.map(msg => (
                <div key={msg.id} className={`message-row ${msg.role}`}>
                  <div className="message-avatar">
                    {msg.role === "user" ? (
                      <img src={user.picture} alt="User" />
                    ) : (
                      "⚡"
                    )}
                  </div>
                  <div className="message-bubble">
                    {parseMarkdown(msg.content)}
                  </div>
                </div>
              ))}
              
              {/* Active Streaming Message Bubble */}
              {streamingMessage && (
                <div className="message-row assistant">
                  <div className="message-avatar">⚡</div>
                  <div className="message-bubble">
                    {parseMarkdown(streamingMessage)}
                  </div>
                </div>
              )}
              
              {/* Loading indicator */}
              {isGenerating && !streamingMessage && (
                <div className="message-row assistant">
                  <div className="message-avatar">⚡</div>
                  <div className="message-bubble" style={{ minWidth: "80px" }}>
                    <div className="typing-indicator-container">
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>
        
        {/* Text Input Panel */}
        <div className="input-panel">
          <form onSubmit={handleSendMessage} className="input-container-box">
            <textarea
              ref={textareaRef}
              rows="1"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask Raze anything..."
              className="chat-textarea"
            />
            <button 
              type="submit" 
              disabled={isGenerating || !inputValue.trim()}
              className="btn-send"
              title="Send Prompt"
            >
              <svg fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"></path>
              </svg>
            </button>
          </form>
          <div className="input-disclaimer">
            Raze uses Google identity tokens. Messages are persisted to PostgreSQL.
          </div>
        </div>
      </div>
    </div>
  );
}
