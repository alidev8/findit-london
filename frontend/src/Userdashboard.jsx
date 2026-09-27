import { useState, useEffect, useRef } from "react";
import "./Dashboard.css";
import MatchesPage from "./Matchespage"

import { apiFetch, assetUrl } from "./Api";
import { ALL_AREAS, LONDON_BOROUGHS, UK_CITIES, LOCATION_OPTIONS, formatDate, formatDateTime, isUkPhone } from "./uk";
import { ItemIcon } from "./Icons";

/* Animated counter */
function CountUp({ to, duration = 1000 }) {
  const [val, setVal] = useState(0);
  const raf = useRef(null);
  useEffect(() => {
    const t0 = performance.now();
    const tick = (now) => {
      const p    = Math.min((now - t0) / duration, 1);
      const ease = 1 - Math.pow(1 - p, 4);
      setVal(Math.round(ease * to));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [to, duration]);
  return <span>{val}</span>;
}

/* Skeleton */
function Sk({ w = "100%", h = 16, r = 8 }) {
  return <span className="db-sk" style={{ width: w, height: h, borderRadius: r, display: "block" }} />;
}

/* Status metadata */
const S_META = {
  active:    { label: "Open",      c: "#1f6f54", bg: "#e7f2ec" },
  unclaimed: { label: "Open",      c: "#1f6f54", bg: "#e7f2ec" },
  matched:   { label: "Matched",   c: "#bb5430", bg: "#fbece4" },
  closed:    { label: "Closed",    c: "#76827d", bg: "#f4f5f2" },
  returned:  { label: "Returned",  c: "#2d5b9a", bg: "#e8f0fb" },
};

/* Format date helper */
const fmtDate = (d) => formatDate(d);

/* Item row */
function ItemRow({ item, showActions, onStatusChange, onDelete, onOpen }) {
  const [status, setStatus]   = useState((item.status || "active").toLowerCase());
  const [saving,  setSaving]  = useState(false);
  const [rowError, setRowError] = useState("");
  const sm = S_META[status] || S_META.active;

  const handleStatus = async (v) => {
    const prev = status;
    setSaving(true);
    setRowError("");
    setStatus(v);
    try {
      await apiFetch(`/items/${item.type}/${item.id}`, {
        method: "PATCH",
        body:   JSON.stringify({ status: v }),
      });
      onStatusChange?.(item.id, v);
    } catch (err) {
      setStatus(prev);
      setRowError(err.message);
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${item.title}"? This also removes any claims or matches for it.`)) return;
    try {
      await apiFetch(`/items/${item.type}/${item.id}`, { method: "DELETE" });
      onDelete?.(item.id);
    } catch (err) {
      setRowError(err.message);
    }
  };

  const location = [item.area, item.city].filter(Boolean).join(", ") || "—";

  return (
    <div className={`db-item ${onOpen ? "db-item--link" : ""}`} onClick={onOpen ? () => onOpen(item.type, item.id) : undefined}>
      <span className={`db-badge db-badge--${item.type}`}>{item.type === "lost" ? "Lost" : "Found"}</span>
      <div className="db-item-body">
        <div className="db-item-title">{item.title}</div>
        {rowError && <div style={{ color: "#b42318", fontSize: 12, marginTop: 2 }}>{rowError}</div>}
        <div className="db-item-sub">
          <span className="db-tag">{item.category}</span>
          <span className="db-dot">·</span>{location}
          <span className="db-dot">·</span>{fmtDate(item.date)}
        </div>
      </div>
      <span className="db-status-pill" style={{ color: sm.c, background: sm.bg }}>
        {sm.label}
      </span>
      {showActions && (
        <div className="db-item-acts" onClick={e => e.stopPropagation()}>
          <select
            className="db-sel"
            value={status}
            disabled={saving}
            onChange={e => handleStatus(e.target.value)}
          >
            <option value={item.type === "found" ? "unclaimed" : "active"}>Open</option>
            <option value="matched">Matched</option>
            <option value="returned">Returned</option>
            <option value="closed">Closed</option>
          </select>
          <button className="db-btn-sm db-btn-del" onClick={handleDelete}>Delete</button>
        </div>
      )}
    </div>
  );
}

/* Bar chart */
const MONTHS = ["J","F","M","A","M","J","J","A","S","O","N","D"];
function BarChart({ data, labels }) {
  const max = Math.max(...data, 1);
  return (
    <div className="db-bars">
      {data.map((v, i) => (
        <div key={i} className="db-bar-wrap">
          <div className="db-bar-track">
            <div className="db-bar-fill"
              style={{ height: `${(v / max) * 100}%`, animationDelay: `${i * 45}ms` }} />
          </div>
          <span className="db-bar-lbl">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

/* Donut */
function Donut({ active = 0, matched = 0, closed = 0 }) {
  const total = active + matched + closed || 1;
  const r = 48, cx = 64, cy = 64, circ = 2 * Math.PI * r;
  const segs = [
    { v: active,  c: "#1f6f54", label: "Open"    },
    { v: matched, c: "#d9683f", label: "Matched" },
    { v: closed,  c: "#d3dad6", label: "Returned / closed" },
  ];
  let off = 0;
  return (
    <div className="db-donut">
      <svg width="128" height="128" viewBox="0 0 128 128">
        {segs.map((s, i) => {
          const d = (s.v / total) * circ;
          const el = (
            <circle key={i} cx={cx} cy={cy} r={r} fill="none"
              stroke={s.c} strokeWidth="17"
              strokeDasharray={`${d} ${circ - d}`}
              strokeDashoffset={-(off - circ * 0.25)}
              className="db-arc"
              style={{ animationDelay: `${i * 180}ms` }}
            />
          );
          off += d;
          return el;
        })}
        <text x={cx} y={cy - 4}  textAnchor="middle" className="db-donut-big">{active + matched + closed}</text>
        <text x={cx} y={cy + 11} textAnchor="middle" className="db-donut-sub">REPORTS</text>
      </svg>
      <div className="db-donut-leg">
        {segs.map(s => (
          <div key={s.label} className="db-leg-row">
            <span className="db-leg-dot" style={{ background: s.c }} />
            <span>{s.label} ({s.v})</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Browse page */
const BROWSE_CITIES = [ALL_AREAS, ...LONDON_BOROUGHS, ...[...UK_CITIES].sort()];
const BROWSE_CATS   = [
  "All","Electronics","Clothing & Accessories","ID & Documents",
  "Keys","Wallets & Cards","Bags & Backpacks","Jewellery & Watches",
  "Books & Stationery","Sports Equipment","Other",
];
const BROWSE_LIMIT  = 20;

function BrowsePage({ onReportLost, onReportFound, onItemClick }) {
  const [query,    setQuery]    = useState("");
  const [city,     setCity]     = useState(ALL_AREAS);
  const [cityOpen, setCityOpen] = useState(false);
  const [type,     setType]     = useState("all");
  const [cat,      setCat]      = useState("All");
  const [items,    setItems]    = useState([]);
  const [total,    setTotal]    = useState(0);
  const [currPage, setCurrPage] = useState(1);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState("");
  const cityRef    = useRef(null);
  const fetchTimer = useRef(null);

  useEffect(() => {
    const h = e => { if (cityRef.current && !cityRef.current.contains(e.target)) setCityOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const doFetch = (page = 1, debounce = false) => {
    clearTimeout(fetchTimer.current);
    const run = async () => {
      setLoading(true); setError("");
      try {
        const params = new URLSearchParams({
          type,
          category: cat  === "All"      ? "" : cat,
          city:     city === ALL_AREAS ? "" : city,
          q:        query,
          page,
          limit:    BROWSE_LIMIT,
        });
        const data = await apiFetch(`/items?${params}`);
        setItems(data.items || []);
        setTotal(data.total || 0);
        setCurrPage(page);
      } catch (e) { setError(e.message); }
      setLoading(false);
    };
    if (debounce) fetchTimer.current = setTimeout(run, 350);
    else run();
  };

  useEffect(() => { doFetch(1, false); }, [type, cat, city]);           // eslint-disable-line
  useEffect(() => { doFetch(1, true);  }, [query]);                     // eslint-disable-line

  const totalPages = Math.ceil(total / BROWSE_LIMIT);

  return (
    <div className="browse-wrap">
      {/* Search strip */}
      <div className="browse-search-strip">
        <div className="browse-inner-bar">
          <div className="browse-city-pick" ref={cityRef} onClick={() => setCityOpen(o => !o)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1f6f54" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
            </svg>
            <span style={{ flex: 1 }}>{city}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
            {cityOpen && (
              <div className="browse-city-dd" style={{ maxHeight: 340, overflowY: "auto" }}>
                {BROWSE_CITIES.map(c => (
                  <div key={c} className={`browse-city-opt ${c === city ? "active" : ""}`}
                    onClick={e => { e.stopPropagation(); setCity(c); setCityOpen(false); }}>
                    {c}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="browse-input-wrap">
            <input className="browse-input" type="text" value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") doFetch(1, false); }}
              placeholder="Search phones, keys, wallets, postcodes…" />
          </div>

          <button className="browse-search-btn" onClick={() => doFetch(1, false)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <span>Search</span>
          </button>
        </div>

        <div className="browse-type-row">
          {[["all","All items"],["lost","Lost"],["found","Found"]].map(([k,l]) => (
            <button key={k}
              className={`browse-type-btn ${type === k ? `active-${k}` : ""}`}
              onClick={() => setType(k)}>{l}</button>
          ))}
          <span style={{ marginLeft:"auto", fontSize:11, color:"#8a9a95", fontWeight:600 }}>
            {loading ? "Loading…" : `${total} item${total !== 1 ? "s" : ""}`}
          </span>
        </div>
      </div>

      {/* Category chips */}
      <div style={{ padding:"12px 28px 0", background:"var(--surf)", borderBottom:"1px solid var(--bdr)" }}>
        <div className="browse-cats">
          {BROWSE_CATS.map(c => (
            <button key={c} className={`browse-cat ${cat === c ? "active" : ""}`}
              onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
        <div style={{ height:10 }} />
      </div>

      {/* Content */}
      <div className="browse-body">
        {loading && (
          <div className="browse-empty">
            <div className="browse-loading-spinner" style={{ width:36, height:36, border:"3px solid #d0ddd6", borderTopColor:"#5dc9a0", borderRadius:"50%", animation:"browse-spin 0.8s linear infinite" }} />
            <p>Finding items…</p>
          </div>
        )}

        {!loading && error && (
          <div className="browse-empty">
            <p style={{ color:"#c0392b" }}>⚠ {error}</p>
            <button className="browse-report-btn browse-report-btn--lost" onClick={() => doFetch(1,false)}>Retry</button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="browse-empty">
            <div className="browse-empty-icon">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#2e7a5e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
            </div>
            <h3>No items found</h3>
            <p>{query
              ? `No results for "${query}" in ${city}. Try different keywords.`
              : "Be the first to report a lost or found item in your community."}</p>
            <div className="browse-report-btns">
              <button className="browse-report-btn browse-report-btn--lost" onClick={onReportLost}>Report Lost Item</button>
              <button className="browse-report-btn browse-report-btn--found" onClick={onReportFound}>Report Found Item</button>
            </div>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <div className="browse-grid-cards">
              {items.map(item => (
                <div key={`${item.type}-${item.id}`} className="browse-card" onClick={() => onItemClick?.(item.type, item.id)} style={{ cursor: "pointer" }}>
                  <div className="browse-card-img">
                    {item.primary_image
                      ? <img src={assetUrl(item.primary_image)} alt={item.item_name}
                          onError={e => { e.target.style.display="none"; e.target.nextSibling.style.display="flex"; }} />
                      : null}
                    <div className="browse-card-placeholder" style={{ display: item.primary_image ? "none" : "flex" }}><ItemIcon /></div>
                    <span className={`browse-card-badge browse-card-badge--${item.type}`}>
                      {item.type === "lost" ? "Lost" : "Found"}
                    </span>
                    {item.type === "lost" && item.reward_offered && (
                      <span className="browse-card-reward">{item.reward_offered} reward</span>
                    )}
                  </div>
                  <div className="browse-card-body">
                    <div className="browse-card-cat">{item.category}</div>
                    <div className="browse-card-title">{item.item_name}</div>
                    {item.description && (
                      <div className="browse-card-desc">
                        {item.description.length > 70 ? item.description.slice(0,70)+"…" : item.description}
                      </div>
                    )}
                    <div className="browse-card-meta">
                      {(item.city || item.area) && (
                        <span>{[item.area, item.city].filter(Boolean).join(", ")}</span>
                      )}
                      <span>{fmtDate(item.date)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="browse-pagination">
                <button className="browse-page-btn" disabled={currPage === 1}
                  onClick={() => doFetch(currPage - 1, false)}>← Prev</button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - currPage) <= 1)
                  .reduce((acc, p, idx, arr) => {
                    if (idx > 0 && p - arr[idx-1] > 1) acc.push("…");
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, i) => p === "…"
                    ? <span key={`e${i}`} style={{ padding:"0 4px", color:"#aaa" }}>…</span>
                    : <button key={p}
                        className={`browse-page-btn ${p === currPage ? "active" : ""}`}
                        onClick={() => doFetch(p, false)}>{p}</button>
                  )}
                <button className="browse-page-btn" disabled={currPage === totalPages}
                  onClick={() => doFetch(currPage + 1, false)}>Next →</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* Nav config */
const NAV = [
  { id: "dashboard", label: "Overview",       Icon: IconGrid   },
  { id: "browse",    label: "Browse Items",    Icon: IconSearch },
  { id: "active",    label: "Active Listings", Icon: IconPulse  },
  { id: "matches", label: "My Matches", Icon: IconLink },
  { id: "lost",      label: "Lost Items",      Icon: IconFlag   },
  { id: "found",     label: "Found Items",     Icon: IconCheck  },
  { id: "history",   label: "History",         Icon: IconClock  },
  { id: "profile",   label: "Settings",        Icon: IconGear   },
];

const ORBS = [
  { s:180, t:"4%",  l:"3%",  d:"0s",   dur:"14s" },
  { s:110, t:"52%", l:"1%",  d:"3s",   dur:"18s" },
  { s:85,  t:"18%", r:"4%",  d:"1.5s", dur:"12s" },
  { s:140, t:"68%", r:"2%",  d:"4s",   dur:"16s" },
  { s:65,  t:"38%", l:"14%", d:"2s",   dur:"20s" },
  { s:95,  t:"82%", l:"42%", d:"5s",   dur:"15s" },
];

/* Main export */
export default function UserDashboard({ onLogout, onBrowse, onReportLost, onReportFound, onItemClick }) {
  const [page,     setPage]     = useState("dashboard");
  const [sub,      setSub]      = useState("all");
  const [sideOpen, setSideOpen] = useState(false);
  const [nOpen,    setNOpen]    = useState(false);
  const nRef = useRef(null);

  // Data state
  const [user,     setUser]     = useState(null);
  const [stats,    setStats]    = useState(null);
  const [items,    setItems]    = useState([]);
  const [activity, setActivity] = useState(Array(12).fill(0));
  const [notifs,   setNotifs]   = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState("");

  // Settings form state
  const [pf, setPf] = useState({
    name:"", email:"", city:"", phone:"",
    oldPw:"", newPw:"", confirmPw:"",
  });
  const [pfSaving, setPfSaving]   = useState(false);
  const [pwSaving, setPwSaving]   = useState(false);
  const [pfMsg,    setPfMsg]      = useState("");
  const [pwMsg,    setPwMsg]      = useState("");

// Initial load: fetch user profile + stats + items
  useEffect(() => {
    (async () => {
      setLoading(true); setError("");
      try {
        // 1. Profile
        const u = await apiFetch("/user/me");
        setUser(u);
        setPf({
          name:      u.name  || "",
          email:     u.email || "",
          city:      u.city  || "",
          phone:     u.phone || "",
          oldPw: "", newPw: "", confirmPw: "",
        });

        // 2. Stats
        const s = await apiFetch("/user/stats");
        setStats(s);

        // 3. My items + monthly activity
        const mine = await apiFetch("/items/mine");
        setItems(mine.items || []);
        setActivity(mine.monthly || Array(12).fill(0));

        // 4. ADDED: Fetch and map user notifications
        const notifData = await apiFetch("/user/notifications");
        setNotifs((notifData.notifications || []).map(n => ({
          id:   n.notification_id,
          text: n.message,
          time: formatDateTime(n.created_at),
          read: !!n.is_read,
        })));

      } catch (e) {
        setError(e.message);
        setUser({ name:"—", email:"—", city:"—", phone:"—" });
        setStats({ totalReports:0, matchFound:0, activeListings:0, returnedItems:0, rating:null });
        setItems([]);
        setActivity(Array(12).fill(0));
        setNotifs([]); // Reset notifications on error
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Close notification panel on outside click
  useEffect(() => {
    const h = e => { if (nRef.current && !nRef.current.contains(e.target)) setNOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const unread   = notifs.filter(n => !n.read).length;
  const markRead = async () => {
    setNotifs(n => n.map(x => ({ ...x, read: true })));
    try {
      await apiFetch("/user/notifications/read", { method: "POST" });
    } catch (e) {
      console.error("Could not mark notifications as read:", e);
    }
  };

  // Filter items for the current sub-tab
  // "unclaimed" is the found-item equivalent of "active" (status_id 5)
  const isActiveStatus = (s) => s === "active" || s === "unclaimed";

  const filtered = items.filter(it => {
    const s = (it.status || "active").toLowerCase();

    if (page === "lost") {
      if (!it.type === "lost") return false;
      if (sub === "lost")   return it.type === "lost";
      if (sub === "active") return it.type === "lost" && s === "active";
      return it.type === "lost";
    }

    if (page === "found") {
      if (sub === "found")  return it.type === "found";
      if (sub === "active") return it.type === "found" && s === "unclaimed";
      return it.type === "found";
    }

    if (page === "active") {
      if (sub === "active")  return isActiveStatus(s);
      if (sub === "matched") return s === "matched";
      return isActiveStatus(s) || s === "matched";
    }

    if (page === "history") {
      if (sub === "matched") return s === "returned";
      if (sub === "closed")  return s === "closed";
      if (sub === "history") return !isActiveStatus(s);
      return !isActiveStatus(s);
    }

    return true;
  });

  // Compute stat values from real items
  const activeCount  = items.filter(i => isActiveStatus((i.status||"active").toLowerCase())).length;
  const matchedCount = items.filter(i => (i.status||"").toLowerCase() === "matched").length;
  const closedCount  = items.filter(i => ["closed","returned"].includes((i.status||"").toLowerCase())).length;

  const STAT_CARDS = [
    { label:"Total Reports",   val: items.length,                  Icon:IconDoc,   ac:"#e7f2ec", c:"#1f6f54", delta:"", dir:"up"   },
    { label:"Matches Found",   val: stats?.matchFound   ?? matchedCount, Icon:IconLink,  ac:"#fdeee5", c:"#d9815f", delta:"—", dir:"up"   },
    { label:"Active Listings", val: stats?.activeListings ?? activeCount, Icon:IconPulse, ac:"#e8f0fe", c:"#3d6fca", delta:"—", dir:"down" },
    { label:"Items Returned",  val: stats?.returnedItems ?? closedCount,  Icon:IconCheck, ac:"#e2f7eb", c:"#2e7a5e", delta:"—", dir:"up"   },
  ];

  const go = (id) => {
    setPage(id); setSideOpen(false);
    // Reset sub-tab to the default first tab for each page
    const defaultSub = {
      dashboard: "all",
      browse:    "all",
      matches: "all",
      active:    "active",
      lost:      "lost",
      found:     "found",
      history:   "history",
      profile:   "all",
    };
    setSub(defaultSub[id] ?? "all");
  };

  const pageTitle = NAV.find(n => n.id === page)?.label ?? "Dashboard";

  // Save profile
  const saveProfile = async () => {
    if (pf.phone && !isUkPhone(pf.phone)) { setPfMsg("✗ Please enter a valid UK phone number, e.g. 07700 900123."); return; }
    setPfSaving(true); setPfMsg("");
    try {
      const result = await apiFetch("/user/me", {
        method: "PATCH",
        body:   JSON.stringify({ phone: pf.phone, city: pf.city }),
      });
      if (result.profile) {
        setPf(p => ({ ...p, phone: result.profile.phone || "", city: result.profile.city || "" }));
        setUser(u => ({ ...u, city: result.profile.city || u.city }));
      }
      setPfMsg("✓ Profile updated successfully.");
    } catch (e) { setPfMsg("✗ " + e.message); }
    setPfSaving(false);
  };

  // Save password
  const savePassword = async () => {
    if (!pf.oldPw || !pf.newPw || !pf.confirmPw) { setPwMsg("✗ Please fill all fields."); return; }
    if (pf.newPw !== pf.confirmPw) { setPwMsg("✗ New passwords don't match."); return; }
    if (pf.newPw.length < 8)       { setPwMsg("✗ Must be at least 8 characters."); return; }
    setPwSaving(true); setPwMsg("");
    try {
      await apiFetch("/user/password", {
        method: "POST",
        body:   JSON.stringify({ oldPassword: pf.oldPw, newPassword: pf.newPw }),
      });
      setPf(p => ({ ...p, oldPw:"", newPw:"", confirmPw:"" }));
      setPwMsg("✓ Password updated.");
    } catch (e) { setPwMsg("✗ " + e.message); }
    setPwSaving(false);
  };

  return (
    <div className="db-root">
      {sideOpen && <div className="db-overlay" onClick={() => setSideOpen(false)} />}

      {/* Sidebar */}
      <aside className={`db-sidebar ${sideOpen ? "open" : ""}`}>
        <div className="db-orbs" aria-hidden="true">
          {ORBS.map((o, i) => (
            <div key={i} className="db-orb" style={{
              width:o.s, height:o.s,
              top:o.t||"auto", left:o.l||"auto", right:o.r||"auto",
              animationDelay:o.d, animationDuration:o.dur,
            }} />
          ))}
        </div>

        {/* Brand */}
        <div className="db-brand">
          <svg width="28" height="18" viewBox="0 0 120 80" fill="none">
            <path d="M4 52 L16 52 L24 20 L32 62 L40 38 L48 46 L58 28 L68 50 L78 40 L90 40 L104 40"
              stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
            <circle cx="104" cy="40" r="6"   fill="rgba(255,255,255,0.3)"/>
            <circle cx="104" cy="40" r="3.5" fill="#fff"/>
            <circle cx="104" cy="40" r="1.8" fill="#f5c96a"/>
          </svg>
          <div>
            <div className="db-brand-name">Find<em>It</em></div>
            <div className="db-brand-sub">Lost &amp; Found</div>
          </div>
          <button className="db-close-x" onClick={() => setSideOpen(false)}>✕</button>
        </div>

        {/* User chip */}
        <div className="db-user">
          <div className="db-avatar">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="8" r="4" fill="rgba(255,255,255,0.85)"/>
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" fill="rgba(255,255,255,0.65)"/>
            </svg>
          </div>
          <div className="db-user-text">
            {loading ? <Sk w={80} h={12} r={4}/> : <strong>{user?.name}</strong>}
            {loading ? <Sk w={60} h={9}  r={3}/> : <span>{user?.city || "My Profile"}</span>}
          </div>
        </div>

        {/* Nav */}
        <nav className="db-nav">
          <div className="db-nav-section">Main</div>
          {NAV.slice(0, 2).map((n, i) => (
            <button key={n.id}
              className={`db-nav-item ${page === n.id ? "active" : ""}`}
              style={{ animationDelay:`${i * 55}ms` }}
              onClick={() => go(n.id)}>
              <n.Icon /><span>{n.label}</span>
              {page === n.id && <span className="db-nav-pip" />}
            </button>
          ))}

          <div className="db-nav-section">My Reports</div>
          {NAV.slice(2, 6).map((n, i) => (
            <button key={n.id}
              className={`db-nav-item ${page === n.id ? "active" : ""}`}
              style={{ animationDelay:`${(i+2)*55}ms` }}
              onClick={() => go(n.id)}>
              <n.Icon /><span>{n.label}</span>
              {page === n.id && <span className="db-nav-pip" />}
            </button>
          ))}

          <div className="db-nav-section">Account</div>
          {NAV.slice(6).map((n, i) => (
            <button key={n.id}
              className={`db-nav-item ${page === n.id ? "active" : ""}`}
              style={{ animationDelay:`${(i+6)*55}ms` }}
              onClick={() => go(n.id)}>
              <n.Icon /><span>{n.label}</span>
              {page === n.id && <span className="db-nav-pip" />}
            </button>
          ))}
        </nav>

        <button className="db-logout" onClick={onLogout}>
          <IconLogout /> Log out
        </button>
      </aside>

      {/* Main */}
      <div className="db-main">

        {/* Topbar */}
        <header className="db-topbar">
          <div className="db-tl">
            <button className="db-burger" onClick={() => setSideOpen(true)}>
              <span/><span/><span/>
            </button>
            <div>
              <h1 className="db-page-title">{pageTitle}</h1>
              <div className="db-breadcrumb"><button onClick={onBrowse} style={{ background: "none", border: "none", padding: 0, color: "inherit", cursor: "pointer", font: "inherit" }}>FindIt London</button> / {pageTitle}</div>
            </div>
          </div>
          <div className="db-tr">
            {/* Notification bell */}
            <div className="db-nb" ref={nRef}>
              <button className="db-nbell" onClick={() => setNOpen(o => !o)}>
                <IconBell />
                {unread > 0 && <span className="db-nbadge">{unread}</span>}
              </button>
              {nOpen && (
                <div className="db-npanel">
                  <div className="db-nhd">
                    <span>Notifications</span>
                    <button onClick={markRead} className="db-nread">Mark all read</button>
                  </div>
                  {notifs.length === 0
                    ? <div className="db-nempty">No notifications yet</div>
                    : notifs.map(n => (
                        <div key={n.id} className={`db-nrow ${n.read ? "read" : "unread"}`}>
                          <div className="db-ntext">{n.text}</div>
                          <div className="db-ntime">{n.time}</div>
                        </div>
                      ))
                  }
                </div>
              )}
            </div>
            <button className="db-pill db-pill--lost"  onClick={onReportLost}>+ Lost</button>
            <button className="db-pill db-pill--found" onClick={onReportFound}>+ Found</button>
          </div>
        </header>

        {/* Overview */}
        {page === "dashboard" && (
          <div className="db-content db-fade">

            {error && (
              <div style={{ background:"#fff0f0", border:"1px solid #f5c8c8", color:"#c0392b",
                borderRadius:10, padding:"10px 16px", fontSize:12, fontWeight:600, marginBottom:16 }}>
                ⚠ {error} — some data may be unavailable.
              </div>
            )}

            {/* Welcome banner */}
            <div className="db-welcome">
              <div className="db-welcome-orb" style={{ width:200, height:200, top:-60, right:-40 }}/>
              <div className="db-welcome-orb" style={{ width:120, height:120, bottom:-50, right:160 }}/>
              <div>
                <h2>Welcome back{user?.name && user.name !== "—" ? `, ${user.name.split(" ")[0]}` : ""}</h2>
                <p>Track your reports, see matches and help reunite items with their owners across London.</p>
              </div>
              <div className="db-welcome-actions">
                <button className="db-welcome-btn db-welcome-btn--lost"  onClick={onReportLost}>Report lost item</button>
                <button className="db-welcome-btn db-welcome-btn--found" onClick={onReportFound}>Report found item</button>
              </div>
            </div>

            {/* Stat cards */}
            <div className="db-stat-grid">
              {STAT_CARDS.map((s, i) => (
                <div key={s.label} className="db-stat" style={{ "--ac":s.c, animationDelay:`${i*70}ms` }}>
                  <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", width:"100%" }}>
                    <div className="db-stat-icon" style={{ background:s.ac, color:s.c }}><s.Icon /></div>
                    <span className={`db-stat-delta ${s.dir}`}>{s.delta}</span>
                  </div>
                  <div className="db-stat-val">
                    {loading ? <Sk w={44} h={28} r={6}/> : <CountUp to={s.val ?? 0} />}
                  </div>
                  <div className="db-stat-label">{s.label}</div>
                </div>
              ))}
            </div>

            {/* Charts row */}
            <div className="db-row2">
              <div className="db-card">
                <div className="db-card-header">
                  <div className="db-card-title">Monthly Activity ({new Date().getFullYear()})</div>
                  <button className="db-card-action" onClick={() => go("active")}>View All</button>
                </div>
                {loading
                  ? <Sk h={120} r={10}/>
                  : <BarChart data={activity} labels={MONTHS} />}
              </div>
              <div className="db-card">
                <div className="db-card-header">
                  <div className="db-card-title">Status Breakdown</div>
                </div>
                {loading
                  ? <div style={{ display:"flex", justifyContent:"center" }}><Sk w={128} h={128} r={64}/></div>
                  : <Donut active={activeCount} matched={matchedCount} closed={closedCount} />}
              </div>
            </div>

            {/* Recent listings */}
            <div className="db-card">
              <div className="db-card-header">
                <div className="db-card-title">Recent Listings</div>
                <button className="db-card-action" onClick={() => go("active")}>See All</button>
              </div>
              {loading
                ? [1,2,3].map(k => <Sk key={k} h={54} r={10} />)
                : items.length === 0
                  ? <div className="db-empty">No listings yet. Start by reporting a lost or found item.</div>
                  : <div className="db-list">
                      {items.slice(0, 4).map(it => <ItemRow key={`${it.type}-${it.id}`} item={it} onOpen={onItemClick} />)}
                    </div>
              }
            </div>

          </div>
        )}

        {/* Browse */}
        {page === "browse" && (
          <BrowsePage onReportLost={onReportLost} onReportFound={onReportFound} onItemClick={onItemClick} />
        )}
        {/* Matches */}
        {page === "matches" && <MatchesPage />}
        {/* LISTING PAGES (active / lost / found / history) */}
        {["active","lost","found","history"].includes(page) && (
          <div className="db-content db-fade">
            <div className="db-tabs">
              {page === "active"  && <><T id="active" l="Active" c={sub} s={setSub}/><T id="matched" l="Matched" c={sub} s={setSub}/></>}
              {page === "lost"    && <><T id="lost"   l="All Lost"  c={sub} s={setSub}/><T id="active" l="Active" c={sub} s={setSub}/></>}
              {page === "found"   && <><T id="found"  l="All Found" c={sub} s={setSub}/><T id="active" l="Active" c={sub} s={setSub}/></>}
              {page === "history" && <><T id="history" l="All" c={sub} s={setSub}/><T id="matched" l="Returned" c={sub} s={setSub}/><T id="closed" l="Closed" c={sub} s={setSub}/></>}
            </div>
            <div className="db-card">
              {loading
                ? [1,2,3].map(k => <Sk key={k} h={58} r={10} />)
                : filtered.length === 0
                  ? <div className="db-empty">Nothing here yet. Use “+ Lost” or “+ Found” above to post an item.</div>
                  : <div className="db-list">
                      {filtered.map(it => (
                        <ItemRow key={`${it.type}-${it.id}`} item={it} showActions onOpen={onItemClick}
                          onStatusChange={(id, v) =>
                            setItems(p => p.map(x => x.id === id && x.type === it.type ? {...x, status:v} : x))
                          }
                          onDelete={(id) =>
                            setItems(p => p.filter(x => !(x.id === id && x.type === it.type)))
                          }
                        />
                      ))}
                    </div>
              }
            </div>
          </div>
        )}

        {/* Settings */}
        {page === "profile" && (
          <div className="db-content db-fade">
            <div className="db-settings">

              {/* Personal Information */}
              <div className="db-card">
                <div className="db-card-title" style={{ marginBottom:18 }}>Personal Information</div>
                <div className="db-av-row">
                  <div className="db-av-circle">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="8" r="4" fill="#a8c8b4"/>
                      <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" fill="#a8c8b4"/>
                    </svg>
                  </div>
                  <div style={{ fontSize: 13, color: "#46524d" }}>{pf.email}</div>
                </div>

                {/* Name — locked */}
                <div className="db-field">
                  <label>Name <span style={{ color:"#d9815f", fontSize:10 }}>— cannot be changed</span></label>
                  <input type="text" value={pf.name} disabled style={{ opacity:0.5, cursor:"not-allowed" }} />
                </div>

                {/* Email — locked */}
                <div className="db-field">
                  <label>Email <span style={{ color:"#d9815f", fontSize:10 }}>— cannot be changed</span></label>
                  <input type="email" value={pf.email} disabled style={{ opacity:0.5, cursor:"not-allowed" }} />
                </div>

                {/* Borough / city — editable */}
                <div className="db-field">
                  <label>Borough / city</label>
                  <select value={pf.city} onChange={e => setPf(p => ({ ...p, city: e.target.value }))}>
                    <option value="">Choose your borough</option>
                    {pf.city && !LOCATION_OPTIONS.some(o => o.value === pf.city) && <option value={pf.city}>{pf.city}</option>}
                    {LOCATION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>

                {/* Phone — editable */}
                <div className="db-field">
                  <label>Phone</label>
                  <input type="tel" value={pf.phone} placeholder="e.g. 07700 900123" autoComplete="tel"
                    onChange={e => setPf(p => ({ ...p, phone: e.target.value }))} />
                </div>

                {pfMsg && (
                  <div style={{ fontSize:12, fontWeight:600, padding:"8px 0",
                    color: pfMsg.startsWith("✓") ? "#1a7a50" : "#c0392b" }}>
                    {pfMsg}
                  </div>
                )}

                <button className="db-save" disabled={pfSaving} onClick={saveProfile}>
                  {pfSaving ? "Saving…" : "Save Changes"}
                </button>
              </div>

              {/* Security */}
              <div className="db-card">
                <div className="db-card-title" style={{ marginBottom:18 }}>Security</div>

                {[["Current Password","oldPw"],["New Password","newPw"],["Confirm Password","confirmPw"]].map(([l,k]) => (
                  <div key={k} className="db-field">
                    <label>{l}</label>
                    <input type="password" value={pf[k]} placeholder="••••••••"
                      onChange={e => setPf(p => ({ ...p, [k]: e.target.value }))} />
                  </div>
                ))}

                {pwMsg && (
                  <div style={{ fontSize:12, fontWeight:600, padding:"8px 0",
                    color: pwMsg.startsWith("✓") ? "#1a7a50" : "#c0392b" }}>
                    {pwMsg}
                  </div>
                )}

                <button className="db-save" disabled={pwSaving} onClick={savePassword}>
                  {pwSaving ? "Updating…" : "Update Password"}
                </button>

                <div className="db-div" />
                <div className="db-card-title" style={{ marginBottom:14 }}>Account Summary</div>
                {[
                  ["Total Reports",   items.length],
                  ["Active Listings", activeCount],
                  ["Matches Found",   stats?.matchFound    ?? matchedCount],
                  ["Items Returned",  stats?.returnedItems ?? closedCount],
                ].map(([k,v]) => (
                  <div key={k} className="db-sumrow">
                    <span>{k}</span>
                    <strong>{loading ? "—" : v ?? "—"}</strong>
                  </div>
                ))}

                <div className="db-div" />
                <button className="db-dangerbtn" onClick={onLogout}>
                  <IconLogout /> Log out
                </button>
              </div>

            </div>
          </div>
        )}

      </div>
    </div>
  );
}

/* Tab helper */
function T({ id, l, c, s }) {
  return <button className={`db-tab ${c === id ? "active" : ""}`} onClick={() => s(id)}>{l}</button>;
}

/* Icons */
function IconGrid()   { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>; }
function IconPulse()  { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>; }
function IconSearch() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>; }
function IconCheck()  { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>; }
function IconClock()  { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg>; }
function IconGear()   { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>; }
function IconBell()   { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>; }
function IconLogout() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>; }
function IconDoc()    { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>; }
function IconLink()   { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>; }
function IconFlag()   { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>; }