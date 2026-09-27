import { useState, useEffect, useRef } from "react";
import "./App.css";
import { apiGet, assetUrl } from "./Api";
import { LONDON_BOROUGHS, UK_CITIES, ALL_AREAS, formatDate, formatReward, statusMeta } from "./uk";
import { ItemIcon, SearchEmptyIcon } from "./Icons";

// Categories MUST match exactly what the forms insert into the DB
// Forms use: Electronics, Wallets & Cards, Keys, Bags & Backpacks,
//            Clothing & Accessories, Jewellery & Watches, Books & Stationery,
//            ID & Documents, Sports Equipment, Other
const CAT_GROUPS = [
  { group: "Tech & valuables", items: ["Electronics", "Jewellery & Watches"] },
  { group: "Everyday carry",   items: ["Wallets & Cards", "Keys", "Bags & Backpacks"] },
  { group: "Documents",        items: ["ID & Documents", "Books & Stationery"] },
  { group: "Other",            items: ["Clothing & Accessories", "Sports Equipment", "Other"] },
];

// Quick-pick chips shown under the search bar (must also match DB values)
const TOP_CATS = [
  "Electronics",
  "Clothing & Accessories",
  "ID & Documents",
  "Keys",
  "Wallets & Cards",
  "Bags & Backpacks",
  "Jewellery & Watches",
  "Other",
];

const CITY_GROUPS = [
  { group: null,                 items: [ALL_AREAS] },
  { group: "London boroughs",    items: LONDON_BOROUGHS },
  { group: "Elsewhere in the UK", items: [...UK_CITIES].sort() },
];
const TYPE_TABS = [["all", "All"], ["lost", "Lost"], ["found", "Found"]];

const LIMIT = 24;

function getInitials(name = "") {
  return name.trim().split(" ").filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "U";
}

function AvatarDropdown({ user, onDashboard, onLogout, size = "hero" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const initials = getInitials(user?.name);
  const isHero   = size === "hero";

  return (
    <div className={isHero ? "hero-avatar-wrap" : "nav-avatar-wrap"} ref={ref}>
      <button
        className={isHero ? "hero-avatar-btn" : "nav-avatar-btn"}
        onClick={() => setOpen(o => !o)}
      >
        <div className={isHero ? "hero-avatar-circle" : "nav-avatar-circle"}>{initials}</div>
        {isHero && (
          <span className="hero-avatar-name">{user?.name?.split(" ")[0] || "Account"}</span>
        )}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
          stroke={isHero ? "rgba(255,255,255,0.8)" : "#2e5e44"}
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0)", transition: "transform 0.2s" }}>
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>

      {open && (
        <div className={`nav-avatar-dropdown ${isHero ? "hero-avatar-dropdown" : ""}`}>
          <div className="nav-avatar-info">
            <div className="nav-av-name">{user?.name || "User"}</div>
            <div className="nav-av-email">{user?.email || ""}</div>
          </div>
          <div className="nav-av-divider" />
          <button className="nav-av-item" onClick={() => { setOpen(false); onDashboard?.(); }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
              <rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
            </svg>
            My dashboard
          </button>
          <button className="nav-av-item logout" onClick={() => { setOpen(false); onLogout?.(); }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export default function Hero({
  onNavigateLogin,
  user: loggedInUser = null,
  onDashboard: onGoToDashboard,
  onLogout,
  onReportLost,
  onReportFound,
  onHowItWorks,
  onCommunity,
  onContact,
  onItemClick,
}) {
  const [scrollY, setScrollY]       = useState(0);
  const [activeLink, setActiveLink] = useState("Browse");
  const [menuOpen, setMenuOpen]     = useState(false);
  const [reports, setReports]       = useState(0);
  const [matches, setMatches]       = useState(0);
  const [cities, setCities]         = useState(0);
  const hasAnimated = useRef(false);

  // Search / filter state
  const [searchQuery, setSearchQuery]           = useState("");
  const [selectedCity, setSelectedCity]         = useState(ALL_AREAS);
  const [activeCategory, setActiveCategory]     = useState("All Categories");
  const [cityOpen, setCityOpen]                 = useState(false);
  const [catDropOpen, setCatDropOpen]           = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [dropdownPos, setDropdownPos]           = useState({ top: 0, left: 0 });
  const [activeType, setActiveType]             = useState("all");

  // Items state
  const [items, setItems]               = useState([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemsError, setItemsError]     = useState("");
  const [totalItems, setTotalItems]     = useState(0);
  const [currentPage, setCurrentPage]   = useState(1);
  const fetchTimeout = useRef(null);

  const catRef  = useRef(null);
  const cityRef = useRef(null);

  useEffect(() => {
    const fn = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  useEffect(() => {
    const handler = e => {
      if (catRef.current  && !catRef.current.contains(e.target))  setCatDropOpen(false);
      if (cityRef.current && !cityRef.current.contains(e.target)) setCityOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (catDropOpen && catRef.current) {
      const rect = catRef.current.getBoundingClientRect();
      setDropdownPos({ top: rect.bottom + 4, left: rect.left });
    }
  }, [catDropOpen, scrollY]);

  const animateCount = (target, setter) => {
    let start = 0;
    if (!target) { setter(0); return; }
    const inc = Math.max(target / (900 / 16), 1);
    const tick = () => {
      start += inc;
      if (start < target) { setter(Math.floor(start)); requestAnimationFrame(tick); }
      else setter(target);
    };
    tick();
  };

  useEffect(() => {
    let cancelled = false;
    apiGet("/items/stats")
      .then((st) => {
        if (cancelled || hasAnimated.current) return;
        hasAnimated.current = true;
        animateCount(st.reports || 0, setReports);
        animateCount(st.matches || 0, setMatches);
        animateCount(st.areas || 0, setCities);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const progress   = 1;       // navbar is always visible in the new design
  const navVisible = true;

  // Fetch items (debounced for search typing, immediate for other filters)
  const doFetch = (page = 1, debounce = false) => {
    clearTimeout(fetchTimeout.current);
    const run = async () => {
      setItemsLoading(true);
      setItemsError("");
      try {
        const params = new URLSearchParams({
          type:     activeType,
          category: activeCategory === "All Categories" ? "" : activeCategory,
          city:     selectedCity   === ALL_AREAS       ? "" : selectedCity,
          q:        searchQuery,
          page,
          limit:    LIMIT,
        });
        const data = await apiGet(`/items?${params}`);
        setItems(data.items || []);
        setTotalItems(data.total || 0);
        setCurrentPage(page);
      } catch (err) {
        setItemsError(err.message);
      }
      setItemsLoading(false);
    };

    if (debounce) {
      fetchTimeout.current = setTimeout(run, 350);
    } else {
      run();
    }
  };

  // Reset to page 1 and refetch whenever filters change
  useEffect(() => {
    doFetch(1, false);
  }, [activeType, activeCategory, selectedCity]); // eslint-disable-line

  // Debounce only the search text
  useEffect(() => {
    doFetch(1, true);
  }, [searchQuery]); // eslint-disable-line

  const totalPages = Math.ceil(totalItems / LIMIT);

  const navLinks = ["Browse", "How It Works", "Community", "Contact"];
  const linkHref = { "Browse": "#/", "How It Works": "#/how-it-works", "Community": "#/community", "Contact": "#/contact" };

  const handleLostClick = () => {
    if (loggedInUser) onReportLost?.();
    else onNavigateLogin?.("login");
  };

  const handleFoundClick = () => {
    if (loggedInUser) onReportFound?.();
    else onNavigateLogin?.("login");
  };

  const orbs = [
    { size: 180, top: "8%",  left: "5%",  delay: "0s",   dur: "14s" },
    { size: 120, top: "60%", left: "2%",  delay: "3s",   dur: "18s" },
    { size: 90,  top: "20%", right: "8%", delay: "1.5s", dur: "12s" },
    { size: 150, top: "70%", right: "4%", delay: "4s",   dur: "16s" },
    { size: 70,  top: "45%", left: "18%", delay: "2s",   dur: "20s" },
    { size: 100, top: "15%", left: "42%", delay: "5s",   dur: "15s" },
    { size: 60,  top: "80%", left: "50%", delay: "0.5s", dur: "11s" },
  ];

  return (
    <>
      <div
        className={`drawer-overlay ${menuOpen || filterDrawerOpen ? "open" : ""}`}
        onClick={() => { setMenuOpen(false); setFilterDrawerOpen(false); }}
      />

      {/* SIDE DRAWER */}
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
          <button className="drawer-close" onClick={() => setMenuOpen(false)}><span/><span/></button>
        </div>
        <nav className="drawer-nav">
          {navLinks.map(link => (
            <a key={link} href={linkHref[link]}
              className={`drawer-link ${activeLink === link ? "active" : ""}`}
              onClick={e => {
                e.preventDefault();
                setActiveLink(link);
                setMenuOpen(false);
                if (link === "How It Works") onHowItWorks?.();
                else if (link === "Community") onCommunity?.();
                else if (link === "Contact")   onContact?.();
              }}>
              <span className="drawer-link-text">{link}</span>
              <span className="drawer-link-arrow">→</span>
            </a>
          ))}
        </nav>
        <div className="drawer-actions">
          {loggedInUser ? (
            <>
              <button className="drawer-btn ghost" onClick={() => { setMenuOpen(false); onGoToDashboard?.(); }}>
                {loggedInUser.role === "admin" ? "Admin" : "My dashboard"}
              </button>
              <button className="drawer-btn solid" onClick={() => { setMenuOpen(false); onLogout?.(); }}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button className="drawer-btn ghost" onClick={() => { setMenuOpen(false); onNavigateLogin("login"); }}>
                Sign in
              </button>
              <button className="drawer-btn solid" onClick={() => { setMenuOpen(false); onNavigateLogin("signup"); }}>
                Create account
              </button>
            </>
          )}
        </div>
      </aside>

      {/* MOBILE FILTER DRAWER */}
      <aside className={`filter-drawer ${filterDrawerOpen ? "open" : ""}`}>
        <div className="filter-drawer-header">
          <span className="filter-drawer-title">Filter &amp; Categories</span>
          <button className="drawer-close" onClick={() => setFilterDrawerOpen(false)}><span/><span/></button>
        </div>
        <div className="filter-drawer-section">
          <div className="filter-drawer-section-title">Area</div>
          {CITY_GROUPS.map(grp => (
            <div key={grp.group || "all"}>
              {grp.group && <div className="filter-drawer-group-title">{grp.group}</div>}
              {grp.items.map(c => (
                <div key={c}
                  className={`filter-drawer-option ${grp.group ? "filter-drawer-option--sub" : ""} ${c === selectedCity ? "active" : ""}`}
                  onClick={() => { setSelectedCity(c); setFilterDrawerOpen(false); }}>
                  {c}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="filter-drawer-section">
          <div className="filter-drawer-section-title">Categories</div>
          <div
            className={`filter-drawer-option ${activeCategory === "All Categories" ? "active" : ""}`}
            onClick={() => { setActiveCategory("All Categories"); setFilterDrawerOpen(false); }}>
            All Categories
          </div>
          {CAT_GROUPS.map(grp => (
            <div key={grp.group}>
              <div className="filter-drawer-group-title">{grp.group}</div>
              {grp.items.map(item => (
                <div key={item}
                  className={`filter-drawer-option filter-drawer-option--sub ${activeCategory === item ? "active" : ""}`}
                  onClick={() => { setActiveCategory(item); setFilterDrawerOpen(false); }}>
                  {item}
                </div>
              ))}
            </div>
          ))}
        </div>
      </aside>

      {/* STICKY NAVBAR */}
      <nav className="navbar" style={{
        pointerEvents: navVisible ? "all" : "none",
        opacity: progress,
        transform: `translateY(${(1 - progress) * -100}%)`,
      }}>
        <div className="nav-logo" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} style={{ cursor: "pointer" }}>
          <div className="nav-logo-findit">Find<span>It</span></div>
          <div className="nav-logo-sub">London</div>
        </div>

        <div className="nav-links desktop-only">
          {navLinks.map(link => (
            <a key={link} href={linkHref[link]}
              className={activeLink === link ? "active" : ""}
              onClick={e => {
                e.preventDefault();
                setActiveLink(link);
                if (link === "How It Works") onHowItWorks?.();
                else if (link === "Community") onCommunity?.();
                else if (link === "Contact")   onContact?.();
              }}>
              {link}<span className="nav-underline"/>
            </a>
          ))}
        </div>

        <div className="nav-actions desktop-only">
          {loggedInUser ? (
            <AvatarDropdown user={loggedInUser} onDashboard={onGoToDashboard} onLogout={onLogout} size="nav" />
          ) : (
            <div style={{ display: "flex", gap: 8 }}>
              <button className="nav-btn nav-btn-ghost" onClick={() => onNavigateLogin("login")}>Sign in</button>
              <button className="nav-btn nav-btn-solid" onClick={() => onNavigateLogin("signup")}>Create account</button>
            </div>
          )}
        </div>

        <button className="burger-btn tablet-mobile-only" onClick={() => setMenuOpen(true)} aria-label="Open menu">
          <span className="burger-line"/><span className="burger-line"/><span className="burger-line"/>
        </button>
      </nav>

      {/* HERO */}
      <section className="hero">
        <div className="hero-orbs" aria-hidden="true">
          {orbs.map((orb, i) => (
            <div key={i} className="hero-orb" style={{
              width: orb.size, height: orb.size,
              top: orb.top || "auto", left: orb.left || "auto", right: orb.right || "auto",
              animationDelay: orb.delay, animationDuration: orb.dur,
            }}/>
          ))}
        </div>

        <div className="hero-auth desktop-only">
          {loggedInUser ? (
            <AvatarDropdown user={loggedInUser} onDashboard={onGoToDashboard} onLogout={onLogout} size="hero" />
          ) : (
            <button className="hero-auth-btn hero-auth-solid" onClick={() => onNavigateLogin("signup")}>
              Sign Up
            </button>
          )}
        </div>

        <div className="hero-eyebrow"><span className="hero-eyebrow-dot" />London &amp; UK lost property, made simple</div>

        <div className="hero-top">
          <div className="logo-group">
            <div className="logo-row">
              <svg className="pulse-svg" viewBox="0 0 130 56" fill="none">
                <polyline className="pulse-line"
                  points="4,28 20,28 26,10 32,46 38,14 44,40 50,28 70,28 80,28"
                  stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                <line className="pulse-line" x1="80" y1="28" x2="126" y2="28"
                  stroke="white" strokeWidth="3" strokeLinecap="round" style={{ animationDelay: "0.9s" }}/>
                <circle className="pulse-dot" cx="80" cy="28" r="6" fill="#d96b3a"/>
              </svg>
              <div className="logo-text-stack">
                <div className="logo-findit">Find<span className="it">It</span></div>
                <div className="logo-lostfound">
                  <span className="lost">LOST </span>
                  <span className="amp-found">&amp; FOUND</span>
                </div>
              </div>
            </div>
          </div>
          <div className="hero-tagline-right">
            Lost or found something? Post it in a minute and we&rsquo;ll look for a match.
          </div>
        </div>

        <div className="hero-reuniting">
          Reuniting Londoners with <span className="highlight">what matters most</span>
        </div>

        <div className="hero-buttons">
          <button className="btn btn-lost" onClick={handleLostClick}>I lost something</button>
          <button className="btn btn-found" onClick={handleFoundClick}>I found something</button>
        </div>

        <div className="hero-stats">
          <div className="stat"><span className="stat-num">{reports}</span><span className="stat-label">{Number(reports) === 1 ? "item reported" : "items reported"}</span></div>
          <div className="stat"><span className="stat-num">{matches}</span><span className="stat-label">{Number(matches) === 1 ? "match made" : "matches made"}</span></div>
          <div className="stat"><span className="stat-num">{cities}</span><span className="stat-label">{Number(cities) === 1 ? "area covered" : "areas covered"}</span></div>
        </div>

        <div className="scroll-hint"><span>Scroll</span><div className="scroll-chevron"/></div>
      </section>

      {/* Browse section */}
      <div className="homepage-browse">

        <div className="browse-search-bar">
          <div className="search-bar-inner">

            {/* City picker */}
            <div className="search-city" ref={cityRef}
              onClick={() => { setCityOpen(!cityOpen); setCatDropOpen(false); }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1f6f54" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              <span>{selectedCity}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
              {cityOpen && (
                <div className="search-city-dropdown">
                  {CITY_GROUPS.map(grp => (
                    <div key={grp.group || "all"}>
                      {grp.group && <div className="search-city-group">{grp.group}</div>}
                      {grp.items.map(c => (
                        <div key={c}
                          className={`search-city-option ${c === selectedCity ? "active" : ""}`}
                          onClick={e => { e.stopPropagation(); setSelectedCity(c); setCityOpen(false); }}>
                          {c}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="search-divider"/>

            <div className="search-input-wrap">
              <input
                type="text"
                className="search-input"
                placeholder="Search phones, keys, wallets, bank cards, postcodes…"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") doFetch(1, false); }}
              />
            </div>

            <button className="search-btn" onClick={() => doFetch(1, false)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <span className="search-btn-text">Search</span>
            </button>
          </div>

          {/* Category row — desktop */}
          <div className="search-categories desktop-only">
            <div className="search-cat-all-wrap" ref={catRef}>
              <button
                className={`search-cat-btn search-cat-btn--all ${activeCategory === "All Categories" ? "search-cat-btn--active" : ""}`}
                onClick={() => { setCatDropOpen(!catDropOpen); }}>
                <strong>All Categories</strong>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                  style={{ marginLeft: 5, transform: catDropOpen ? "rotate(180deg)" : "rotate(0)", transition: "transform 0.2s" }}>
                  <polyline points="6 9 12 15 18 9"/>
                </svg>
              </button>

              {catDropOpen && (
                <div className="cat-mega-dropdown" style={{ top: dropdownPos.top, left: dropdownPos.left }}>
                  {/* All option */}
                  <div className="cat-mega-group">
                    <div className="cat-mega-group-title">Show All</div>
                    <div
                      className={`cat-mega-item ${activeCategory === "All Categories" ? "active" : ""}`}
                      onClick={() => { setActiveCategory("All Categories"); setCatDropOpen(false); }}>
                      All Categories
                    </div>
                  </div>
                  {CAT_GROUPS.map(grp => (
                    <div key={grp.group} className="cat-mega-group">
                      <div className="cat-mega-group-title">{grp.group}</div>
                      {grp.items.map(item => (
                        <div key={item}
                          className={`cat-mega-item ${activeCategory === item ? "active" : ""}`}
                          onClick={() => { setActiveCategory(item); setCatDropOpen(false); }}>
                          {item}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {TOP_CATS.map(cat => (
              <button key={cat}
                className={`search-cat-btn ${activeCategory === cat ? "search-cat-btn--active" : ""}`}
                onClick={() => setActiveCategory(activeCategory === cat ? "All Categories" : cat)}>
                {cat}
              </button>
            ))}
          </div>

          {/* Filter button — mobile/tablet */}
          <div className="search-categories tablet-mobile-only" style={{ paddingBottom: 10 }}>
            <button className="mobile-filter-btn" onClick={() => setFilterDrawerOpen(true)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="4" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="11" y1="18" x2="13" y2="18"/>
              </svg>
              Filter &amp; Categories
              {activeCategory !== "All Categories" && <span className="mobile-filter-badge">1</span>}
            </button>
            {activeCategory !== "All Categories" && (
              <span className="mobile-active-cat">{activeCategory}</span>
            )}
          </div>
        </div>

        {/* TYPE FILTER TABS (Count only) */}
        <div className="browse-type-tabs" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {TYPE_TABS.map(([k, l]) => (
            <button key={k} className={`browse-type-pill ${activeType === k ? "is-active" : ""}`} onClick={() => setActiveType(k)}>{l}</button>
          ))}
          <span className="browse-count" style={{ marginLeft: "auto" }}>
            {itemsLoading ? "Loading…" : `${totalItems} item${totalItems !== 1 ? "s" : ""}`}
          </span>
        </div>

        {/* BROWSE CONTENT */}
        <div className="browse-content" style={{ alignItems: "stretch" }}>
          {itemsLoading && (
            <div className="browse-loading">
              <div className="browse-loading-spinner" />
              <span>Finding items…</span>
            </div>
          )}

          {!itemsLoading && itemsError && (
            <div className="browse-error">
              <span>⚠ {itemsError}</span>
              <button onClick={() => doFetch(currentPage, false)}>Retry</button>
            </div>
          )}

          {!itemsLoading && !itemsError && items.length === 0 && (
            <div className="browse-empty">
              <div className="browse-empty-icon"><SearchEmptyIcon /></div>
              <h3>No items found</h3>
              <p>Try another search, category or area — or be the first to report it.</p>
              <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
                <button className="btn btn-lost" onClick={handleLostClick}>Report a lost item</button>
                <button className="btn btn-found" onClick={handleFoundClick}>Report a found item</button>
              </div>
            </div>
          )}

          {!itemsLoading && !itemsError && items.length > 0 && (
            <>
              <div className="browse-grid">
                {items.map(item => (
                  <ItemCard key={`${item.type}-${item.id}`} item={item} onClick={() => onItemClick?.(item.type, item.id)} />
                ))}
              </div>

              {/* PAGINATION */}
              {totalPages > 1 && (
                <div className="browse-pagination">
                  <button
                    className="browse-page-btn"
                    disabled={currentPage === 1}
                    onClick={() => doFetch(currentPage - 1, false)}>
                    ← Prev
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
                    .reduce((acc, p, idx, arr) => {
                      if (idx > 0 && p - arr[idx - 1] > 1) acc.push("…");
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((p, i) =>
                      p === "…" ? (
                        <span key={`e-${i}`} className="browse-page-ellipsis">…</span>
                      ) : (
                        <button
                          key={p}
                          className={`browse-page-btn ${p === currentPage ? "active" : ""}`}
                          onClick={() => doFetch(p, false)}>
                          {p}
                        </button>
                      )
                    )}

                  <button
                    className="browse-page-btn"
                    disabled={currentPage === totalPages}
                    onClick={() => doFetch(currentPage + 1, false)}>
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
        </div>

      </div>
    </>
  );
}

/* Item card */
function ItemCard({ item, onClick }) {
  const isLost = item.type === "lost";
  const sm = statusMeta(item.status);

  return (
    <div className="item-card" onClick={onClick} style={{ cursor: "pointer" }}>
      <div className="item-card__img-wrap">
        {item.primary_image ? (
          <img
            src={assetUrl(item.primary_image)}
            alt={item.item_name}
            className="item-card__img"
            onError={e => { e.target.style.display = "none"; e.target.nextSibling.style.display = "flex"; }}
          />
        ) : null}
        <div className="item-card__img-placeholder" style={{ display: item.primary_image ? "none" : "flex" }}>
          <ItemIcon />
        </div>
        <span className={`item-card__badge item-card__badge--${item.type}`}>
          {isLost ? "Lost" : "Found"}
        </span>
        {isLost && item.reward_offered && (
          <span className="item-card__reward">{formatReward(item.reward_offered)} reward</span>
        )}
      </div>

      <div className="item-card__body">
        <div className="item-card__category" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span>{item.category}</span>
          {sm.tone !== "open" && <span className={`pill pill--${sm.tone}`}>{sm.label}</span>}
        </div>
        <h3 className="item-card__title">{item.item_name}</h3>

        {item.brand && <div className="item-card__brand">{item.brand}</div>}

        {item.colors && (
          <div className="item-card__colors">
            {item.colors.split(", ").map(c => (
              <span key={c} className="item-card__color-chip">{c}</span>
            ))}
          </div>
        )}

        {item.description && (
          <p className="item-card__desc">
            {item.description.length > 80 ? item.description.slice(0, 80) + "…" : item.description}
          </p>
        )}

        <div className="item-card__meta">
          {(item.city || item.area) && (
            <span className="item-card__loc">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              {[item.area, item.city].filter(Boolean).join(", ")}
            </span>
          )}
          <span className="item-card__date">{formatDate(item.date)}</span>
        </div>

        <div className="item-card__reporter">
          Posted by <strong>{item.reporter_name || "a FindIt user"}</strong>
        </div>
      </div>
    </div>
  );
}