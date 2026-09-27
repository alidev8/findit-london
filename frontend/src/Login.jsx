import { useState } from "react";
import "./App.css";
import { apiPost } from "./Api";
import { isEmail } from "./uk";

export default function Login({ onBack, defaultTab = "signup", onLogin, notice }) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [agreed, setAgreed]       = useState(false);
  const [form, setForm]           = useState({ name: "", email: "", password: "" });
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState("");

  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const switchTab = tab => {
    setActiveTab(tab);
    setForm({ name: "", email: "", password: "" });
    setAgreed(false);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const email = form.email.trim().toLowerCase();

    if (activeTab === "signup") {
      if (form.name.trim().length < 2) { setError("Please enter your full name."); return; }
      if (!isEmail(email)) { setError("Please enter a valid email address."); return; }
      if (form.password.length < 8) { setError("Your password needs at least 8 characters."); return; }
      if (!agreed) { setError("Please agree to the terms to create your account."); return; }
    } else if (!email || !form.password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);
    try {
      if (activeTab === "signup") {
        await apiPost("/auth/signup", { name: form.name.trim(), email, password: form.password });
      }
      const data = await apiPost("/auth/login", { email, password: form.password });
      localStorage.setItem("token", data.token);
      localStorage.setItem("role",  data.role);
      onLogin(data);
      return;
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  return (
    <div className="login-page">
      <button className="login-back-btn" onClick={onBack}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Back
      </button>

      <div className="login-card">
        <div className="login-left">
          <div className="login-left-orb login-left-orb-1"/>
          <div className="login-left-orb login-left-orb-2"/>
          <div className="login-left-orb login-left-orb-3"/>
          <p className="login-welcome-text">Welcome to</p>
          <div className="login-logo-icon">
            <svg viewBox="0 0 120 80" fill="none" width="80" height="54">
              <path d="M4 52 L16 52 L24 20 L32 62 L40 38 L48 46 L58 28 L68 50 L78 40 L90 40 L104 40"
                stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
              <circle cx="104" cy="40" r="8" fill="rgba(255,255,255,0.25)"/>
              <circle cx="104" cy="40" r="5" fill="#fff"/>
              <circle cx="104" cy="40" r="2.5" fill="#d96b3a"/>
            </svg>
          </div>
          <div className="login-brand-name">Find<span>It</span></div>
          <div className="login-brand-sub">LOST &amp; FOUND · LONDON</div>
          <p className="login-left-desc">
            London&rsquo;s community lost &amp; found. Report an item in a minute, get matched
            automatically and arrange a safe handover.
          </p>
        </div>

        <div className="login-right">
          <div className="login-tabs">
            <button type="button"
              className={`login-tab ${activeTab === "signup" ? "login-tab--active" : ""}`}
              onClick={() => switchTab("signup")}>Create account</button>
            <button type="button"
              className={`login-tab ${activeTab === "login" ? "login-tab--active" : ""}`}
              onClick={() => switchTab("login")}>Sign in</button>
          </div>

          <h2 className="login-form-title">
            {activeTab === "signup" ? "Create your account" : "Welcome back"}
          </h2>

          {notice && !error && <div className="alert alert--info">{notice}</div>}
          {error && <div className="alert alert--error" role="alert">{error}</div>}

          <form className="login-form" onSubmit={handleSubmit} noValidate>

            <div className={`login-field login-field--conditional ${activeTab === "signup" ? "login-field--show" : "login-field--hide"}`}>
              <label>Full name</label>
              <div className="login-input-wrap">
                <input type="text" name="name" placeholder="e.g. Sam Taylor" autoComplete="name"
                  value={form.name} onChange={handleChange}
                  required={activeTab === "signup"} tabIndex={activeTab === "signup" ? 0 : -1}/>
                <span className="login-check">✓</span>
              </div>
            </div>

            <div className="login-field">
              <label>Email address</label>
              <div className="login-input-wrap">
                <input type="email" name="email" placeholder="you@example.co.uk" autoComplete="email"
                  value={form.email} onChange={handleChange} required/>
                <span className="login-check">✓</span>
              </div>
            </div>

            <div className="login-field">
              <label>Password</label>
              <div className="login-input-wrap">
                <input type="password" name="password"
                  placeholder={activeTab === "signup" ? "At least 8 characters" : "Your password"}
                  autoComplete={activeTab === "signup" ? "new-password" : "current-password"}
                  value={form.password} onChange={handleChange} required minLength={activeTab === "signup" ? 8 : undefined}/>
                <span className="login-check">✓</span>
              </div>
            </div>

            <div className={`login-field--conditional ${activeTab === "signup" ? "login-field--show" : "login-field--hide"}`}>
              <label className="login-terms">
                <input type="checkbox" checked={agreed}
                  onChange={e => setAgreed(e.target.checked)}
                  required={activeTab === "signup"} tabIndex={activeTab === "signup" ? 0 : -1}/>
                <span>I agree to the terms of use and understand my details are only used to reunite lost items (UK GDPR).</span>
              </label>
            </div>

            <button type="submit" className="login-submit-btn" disabled={loading}>
              {loading ? "Please wait…" : activeTab === "signup" ? "Create account" : "Sign in"}
            </button>

          </form>
        </div>
      </div>
    </div>
  );
}