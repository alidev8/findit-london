/* SimpleNav.jsx — shared navbar for HowItWorks, Community, Contact pages */
import { useState } from "react";
import "./App.css";

const NAV_LINKS = [
  { label: "Browse",       key: null,           href: "#/" }, // goes back to hero/home
  { label: "How It Works", key: "onHowItWorks", href: "#/how-it-works" },
  { label: "Community",    key: "onCommunity",  href: "#/community" },
  { label: "Contact",      key: "onContact",    href: "#/contact" },
];

export default function SimpleNav({
  active = "",
  onHome,
  onHowItWorks,
  onCommunity,
  onContact,
  onSignUp,
  onLogin,
  onDashboard,
  onLogout,
  user,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handlers = { onHowItWorks, onCommunity, onContact };

  const handleClick = (link) => {
    setMenuOpen(false);
    if (link.key === null) onHome?.();           // "Browse" → back to hero
    else handlers[link.key]?.();
  };


  return (
    <>
      {/* Overlay */}
      {menuOpen && (
        <div
          className="drawer-overlay open"
          onClick={() => setMenuOpen(false)}
        />
      )}

      {/* Mobile side drawer */}
      <aside className={`side-drawer ${menuOpen ? "open" : ""}`}>
        <div className="drawer-header">
          <div className="drawer-header-content">
            <svg width="36" height="24" viewBox="0 0 120 80" fill="none">
              <path d="M4 52 L16 52 L24 20 L32 62 L40 38 L48 46 L58 28 L68 50 L78 40 L90 40 L104 40"
                stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
              <circle cx="104" cy="40" r="8" fill="rgba(255,255,255,0.25)"/>
              <circle cx="104" cy="40" r="5" fill="#fff"/>
              <circle cx="104" cy="40" r="2.5" fill="#d96b3a"/>
            </svg>
            <p className="drawer-tagline">Where lost things find their way home</p>
          </div>
          <button className="drawer-close" onClick={() => setMenuOpen(false)}>
            <span/><span/>
          </button>
        </div>
        <nav className="drawer-nav">
          {NAV_LINKS.map(link => (
            <a key={link.label} href={link.href}
              className={`drawer-link ${active === link.label ? "active" : ""}`}
              onClick={e => { e.preventDefault(); handleClick(link); }}>
              <span className="drawer-link-text">{link.label}</span>
              <span className="drawer-link-arrow">→</span>
            </a>
          ))}
        </nav>
        <div className="drawer-actions">
          {user ? (
            <>
              <button className="drawer-btn ghost" onClick={() => { setMenuOpen(false); onDashboard?.(); }}>
                {user.role === "admin" ? "Admin" : "My dashboard"}
              </button>
              <button className="drawer-btn solid" onClick={() => { setMenuOpen(false); onLogout?.(); }}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button className="drawer-btn ghost" onClick={() => { setMenuOpen(false); (onLogin || onSignUp)?.(); }}>
                Sign in
              </button>
              <button className="drawer-btn solid" onClick={() => { setMenuOpen(false); onSignUp?.(); }}>
                Create account
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Sticky navbar */}
      <nav className="navbar" style={{ opacity: 1, transform: "none", pointerEvents: "all", position: "sticky", top: 0 }}>
        {/* Logo */}
        <button
          className="nav-logo"
          onClick={onHome}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}
        >
          <div className="nav-logo-findit">Find<span>It</span></div>
          <div className="nav-logo-sub">London</div>
        </button>

        {/* Desktop links */}
        <div className="nav-links desktop-only">
          {NAV_LINKS.map(link => (
            <a key={link.label} href={link.href}
              className={active === link.label ? "active" : ""}
              onClick={e => { e.preventDefault(); handleClick(link); }}>
              {link.label}<span className="nav-underline"/>
            </a>
          ))}
        </div>

        {/* Desktop right */}
        <div className="nav-actions desktop-only">
          {user ? (
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <button className="nav-btn nav-btn-ghost" onClick={onDashboard}>
                {user.role === "admin" ? "Admin" : "My dashboard"}
              </button>
              <button className="nav-btn nav-btn-ghost" onClick={onLogout}>Log out</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button className="nav-btn nav-btn-ghost" onClick={onLogin || onSignUp}>Sign in</button>
              <button className="nav-btn nav-btn-solid" onClick={onSignUp}>Create account</button>
            </div>
          )}
        </div>

        {/* Mobile burger */}
        <button className="burger-btn tablet-mobile-only" onClick={() => setMenuOpen(true)} aria-label="Open menu">
          <span className="burger-line"/><span className="burger-line"/><span className="burger-line"/>
        </button>
      </nav>
    </>
  );
}