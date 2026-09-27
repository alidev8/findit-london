import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import './AdminDashboard.css';
import { apiFetch } from "./Api";
import { formatDateTime } from "./uk";

/* Admin dashboard */

// Brand palette
const PINK       = "#1f6f54";   // primary
const PINK_LIGHT = "#e7f2ec";
const TEXT       = "#17211d";
const MUTED      = "#76827d";
const BORDER     = "#e5e9e6";

const G = {
  pink:   "#1f6f54",
  red:    "#bb5430",
  purple: "#5b4b8a",
  orange: "#a86a14",
  green:  "#2f7d5b",
  blue:   "#2d5b9a",
};

/* Toast notifications */
const TOAST_EVENT = "findit:admin-toast";
const toast = (message, kind = "error") =>
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { message, kind } }));

function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const on = (e) => {
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev, { id, ...e.detail }]);
      setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 4500);
    };
    window.addEventListener(TOAST_EVENT, on);
    return () => window.removeEventListener(TOAST_EVENT, on);
  }, []);
  return (
    <div style={{ position: "fixed", bottom: 20, right: 20, zIndex: 3000, display: "flex", flexDirection: "column", gap: 8, maxWidth: 360 }}>
      {items.map((t) => (
        <div key={t.id} className={`alert ${t.kind === "error" ? "alert--error" : "alert--success"}`} style={{ margin: 0, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

/* SVG charts */
function DonutChart({ pct, color = PINK, size = 110, label }) {
  const r = 38; const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} fill="none" stroke={PINK_LIGHT} strokeWidth="10" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="10"
          strokeDasharray={`${dash} ${circ}`} strokeDashoffset={circ * 0.25}
          strokeLinecap="round" />
        <text x="50" y="48" textAnchor="middle" fontSize="16" fontWeight="800" fill={color} fontFamily="Inter, sans-serif">{pct}%</text>
        {label && <text x="50" y="62" textAnchor="middle" fontSize="8" fill={MUTED} fontFamily="Inter, sans-serif">{label}</text>}
      </svg>
    </div>
  );
}

/* Shared UI */
const TabPills = ({ tabs, active, onChange }) => (
  <div className="tab-pills">
    {tabs.map(t => (
      <button key={t} className={`tab-pill${active === t ? " active" : ""}`} onClick={() => onChange(t)}>{t}</button>
    ))}
  </div>
);

const StatusBadge = ({ s }) => {
  const map = {
    Active:"active", active:"active", Matched:"matched", matched:"matched",
    Removed:"removed", removed:"removed", Pending:"pending", pending:"pending",
    Suspended:"suspended", Banned:"banned", Resolved:"resolved", reviewed:"resolved",
    Investigating:"invest", confirmed:"accepted", verified:"accepted", rejected:"flagged", Rejected:"flagged",
    Completed:"completed", completed:"completed", approved:"accepted", dismissed:"removed", under_review:"pending",
    Suggested:"suggested", Accepted:"accepted", Flagged:"flagged",
  };
  return <span className={`badge badge-${map[s] || "pink"}`}>{s}</span>;
};

const ActBtn = ({ label, color, onClick, disabled }) => (
  <button className="act-btn" style={{ borderColor: color, color }} onClick={onClick} disabled={disabled}>
    {label}
  </button>
);

/* Simple line icons for the overview cards */
const STAT_ICONS = {
  US: <><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.5.8 2.6 2.5 3 5.2"/></>,
  LS: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
  MT: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></>,
  CL: <><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></>,
  FG: <><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></>,
};

const StatCard = ({ val, label, sub, icon, grad }) => (
  <div className="stat-card" style={{ "--accent": grad }}>
    <div>
      <div className="stat-card-val">{val}</div>
      <div className="stat-card-label">{label}</div>
      {sub && <div className="stat-card-sub">{sub}</div>}
    </div>
    <div className="stat-card-icon" aria-hidden="true">
      {STAT_ICONS[icon]
        ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{STAT_ICONS[icon]}</svg>
        : icon}
    </div>
  </div>
);

const Loader = () => (
  <div style={{ textAlign:"center", padding:40, color:MUTED, fontSize:13, fontWeight:600 }}>
    Loading…
  </div>
);

const entityTypeLabel = (entity) => {
  if (entity === "user") return "User";
  if (entity === "lost_item") return "Lost Item";
  if (entity === "found_item") return "Found Item";
  return entity || "—";
};

function ClaimDetailModal({ claim, onClose, onApprove, onReject }) {
  if (!claim) return null;

  return createPortal(
    <div className="report-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="report-modal" onClick={e => e.stopPropagation()}>
        <button type="button" className="report-modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="report-modal-header">
          <div>
            <div className="report-modal-eyebrow">Claim #{claim.claim_id}</div>
            <h3 className="report-modal-title">{claim.item_name || "Item"}</h3>
            <div className="report-modal-meta">
              {claim.item_type} item · claimant {claim.claimant_name}
            </div>
          </div>
          <StatusBadge s={claim.status} />
        </div>

        <div className="report-modal-grid">
          {[
            ["Claimant", claim.claimant_name],
            ["Date", claim.date],
            ["Item type", claim.item_type],
            ["Status", claim.status],
          ].map(([k, v]) => (
            <div key={k} className="report-modal-cell">
              <div className="report-modal-cell-k">{k}</div>
              <div className="report-modal-cell-v">{v}</div>
            </div>
          ))}
        </div>

        <div className="report-modal-desc-block">
          <div className="report-modal-desc-label">Proof / description</div>
          <p className="report-modal-desc">
            {claim.proof_description?.trim() ? claim.proof_description : "No proof provided."}
          </p>
        </div>

        {claim.rejection_reason && (
          <div className="report-modal-action-note">
            <span>Rejection reason:</span> {claim.rejection_reason}
          </div>
        )}

        {claim.status === "pending" && (
          <div className="report-modal-footer">
            <ActBtn label="Approve Claim" color="#388e3c" onClick={() => onApprove(claim.claim_id)} />
            <ActBtn label="Reject Claim" color="#c62828" onClick={() => onReject(claim)} />
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function ReportDetailModal({ report, onClose, onReviewed, onDismiss }) {
  if (!report) return null;

  return createPortal(
    <div className="report-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="report-modal" onClick={e => e.stopPropagation()}>
        <button type="button" className="report-modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="report-modal-header">
          <div>
            <div className="report-modal-eyebrow">Report #{report.report_id}</div>
            <h3 className="report-modal-title">{report.target_name}</h3>
            <div className="report-modal-meta">
              {entityTypeLabel(report.reported_entity)} · reported by {report.reporter_name}
            </div>
          </div>
          <StatusBadge s={report.status} />
        </div>

        <div className="report-modal-grid">
          {[
            ["Reason", report.reason],
            ["Date", report.date],
            ["Reporter", report.reporter_name],
            ["Type", entityTypeLabel(report.reported_entity)],
          ].map(([k, v]) => (
            <div key={k} className="report-modal-cell">
              <div className="report-modal-cell-k">{k}</div>
              <div className="report-modal-cell-v">{v}</div>
            </div>
          ))}
        </div>

        <div className="report-modal-desc-block">
          <div className="report-modal-desc-label">Description</div>
          <p className="report-modal-desc">
            {report.description?.trim() ? report.description : "No description provided."}
          </p>
        </div>

        {report.action_taken && (
          <div className="report-modal-action-note">
            <span>Action taken:</span> {report.action_taken}
          </div>
        )}

        <div className="report-modal-footer">
          <ActBtn label="Mark Reviewed" color="#388e3c" onClick={() => onReviewed(report.report_id)} />
          <ActBtn label="Dismiss" color="#f57c00" onClick={() => onDismiss(report.report_id)} />
        </div>
      </div>
    </div>,
    document.body
  );
}

/* Overview */
function SOverview() {
  const [stats,   setStats]   = useState(null);
  const [reports, setReports] = useState([]);
  const [claims,  setClaims]  = useState([]);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [s, r, c, m] = await Promise.all([
          apiFetch("/admin/stats"),
          apiFetch("/admin/reports?tab=listings"),
          apiFetch("/admin/claims?tab=pending"),
          apiFetch("/admin/matches?tab=accepted"),
        ]);
        setStats(s);
        setReports(r.reports || []);
        setClaims(c.claims || []);
        setMatches(m.matches || []);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, []);

  if (loading) return <Loader />;
  if (!stats) return <div style={{ padding:40, color:"#c62828" }}>Failed to load stats.</div>;

  const total = stats.totalListings || 1;
  const resolvedPct = Math.min(100, Math.round((((stats.returnedItems || 0)) / total) * 100));

  return (
    <div className="section-enter">
      <div className="stat-row">
        <StatCard val={stats.totalUsers}    label="Users"          sub={`${stats.unreadMessages ?? 0} unread messages`} icon="US" grad={G.pink} />
        <StatCard val={stats.totalListings} label="Listings"       sub={`${stats.lostListings} lost · ${stats.foundListings} found`} icon="LS" grad={G.red} />
        <StatCard val={stats.totalMatches}  label="Confirmed matches" sub={`${stats.suggestedMatches ?? 0} suggestions to review`} icon="MT" grad={G.green} />
        <StatCard val={stats.pendingClaims ?? 0} label="Pending claims" sub="Waiting for review" icon="CL" grad={G.blue} />
        <StatCard val={stats.pendingReports} label="Open reports" sub={`${stats.resolvedToday} handled today`} icon="FG" grad={G.orange} />
      </div>

      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="panel">
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
            <div>
              <div className="panel-title">Listings Summary</div>
              <div className="panel-sub">Overview of all listings</div>
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:28 }}>
            <DonutChart pct={resolvedPct} color={PINK} size={110} label="returned" />
            <div>
              <div style={{ fontSize:28, fontWeight:800, color:TEXT }}>{stats.totalListings}</div>
              <div style={{ fontSize:12, color:MUTED, marginTop:2 }}>Total Listings</div>
            </div>
          </div>
          <div style={{ display:"flex", gap:0, marginTop:20, borderTop:`1px solid ${BORDER}`, paddingTop:16 }}>
            {[
              [stats.lostListings, "Lost", "items"],
              [stats.foundListings, "Found", "items"],
              [stats.returnedItems ?? 0, "Returned", "items"],
            ].map(([n, l, s]) => (
              <div key={l} style={{ flex:1, textAlign:"center", borderRight:`1px solid ${BORDER}` }} className="summary-num">
                <div className="n">{n}</div>
                <div className="l">{l}</div>
                <div style={{ fontSize:10, color:MUTED }}>{s}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-title">Platform Activity</div>
          <div className="panel-sub">Quick overview</div>
          <div style={{ marginTop:20 }}>
            {[
              ["Total Users", stats.totalUsers, PINK],
              ["Lost Items", stats.lostListings, "#e53935"],
              ["Found Items", stats.foundListings, "#8e24aa"],
              ["Matches", stats.totalMatches, "#388e3c"],
              ["Pending Claims", stats.pendingClaims ?? 0, "#1565c0"],
              ["Pending Reports", stats.pendingReports, "#ef6c00"],
            ].map(([label, val, color]) => (
              <div key={label} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:`1px solid ${BORDER}` }}>
                <span style={{ fontSize:12, fontWeight:600, color:TEXT }}>{label}</span>
                <span style={{ fontSize:16, fontWeight:800, color }}>{val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-title" style={{ marginBottom:4 }}>Recent Claims</div>
          <div className="panel-sub" style={{ marginBottom:16 }}>Waiting for you in Claims</div>
          {claims.length === 0
            ? <div style={{ color:MUTED, fontSize:12, padding:16 }}>No pending claims yet.</div>
            : claims.slice(0, 3).map((item, i) => (
              <div key={item.claim_id} className="trend-item">
                <div className="trend-num">#{i + 1}</div>
                <div className="trend-info">
                  <div className="trend-name">{item.item_name}</div>
                  <div className="trend-sub">{item.claimant_name} · {item.date}</div>
                </div>
                <StatusBadge s={item.status} />
              </div>
            ))
          }
        </div>

        <div className="panel">
          <div className="panel-title" style={{ marginBottom:4 }}>Recent Reports</div>
          <div className="panel-sub" style={{ marginBottom:16 }}>Needs your attention</div>
          {reports.length === 0
            ? <div style={{ color:MUTED, fontSize:12, padding:16 }}>No reports yet.</div>
            : reports.slice(0, 3).map((item, i) => (
              <div key={item.report_id} className="trend-item">
                <div className="trend-num">#{i + 1}</div>
                <div className="trend-info">
                  <div className="trend-name">{item.target_name}</div>
                  <div className="trend-sub">{item.reason} · {item.date}</div>
                </div>
                <StatusBadge s={item.status} />
              </div>
            ))
          }
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 20 }}>
        <div className="panel">
          <div className="panel-title" style={{ marginBottom:4 }}>Recent Matches</div>
          <div className="panel-sub" style={{ marginBottom:16 }}>Owners and finders you have put in touch</div>
          {matches.length === 0
            ? <div style={{ color:MUTED, fontSize:12, padding:16 }}>No matches yet.</div>
            : matches.slice(0, 3).map((item) => (
              <div key={item.match_id} className="trend-item">
                <div className="trend-info">
                  <div className="trend-name">{item.lost_item_name} ↔ {item.found_item_name}</div>
                  <div className="trend-sub">Score: {item.score}% · {item.date}</div>
                </div>
                <div className="trend-img" style={{ background:"#e8f5e9", color:"#388e3c" }}>✓</div>
              </div>
            ))
          }
        </div>
      </div>
    </div>
  );
}

/* User management */
function SUsers() {
  const [tab, setTab]         = useState("All users");
  const [search, setSearch]   = useState("");
  const [profile, setProfile] = useState(null);
  const [users, setUsers]     = useState([]);
  const [loading, setLoading] = useState(true);

  const tabMap = { "All users":"all", "Suspended":"suspended" };

  const fetchUsers = async (t, q) => {
    setLoading(true);
    try {
      const data = await apiFetch(`/admin/users?tab=${tabMap[t] || 'all'}&q=${encodeURIComponent(q)}`);
      setUsers(data.users || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { fetchUsers(tab, search); }, [tab]); // eslint-disable-line
  useEffect(() => { const t = setTimeout(() => fetchUsers(tab, search), 400); return () => clearTimeout(t); }, [search]); // eslint-disable-line

  const handleAction = async (userId, action) => {
    const verb = { suspend: "Suspend", activate: "Reactivate", delete: "Permanently delete" }[action] || action;
    if (!window.confirm(`${verb} this user?${action === "delete" ? " All their listings, claims and matches will be removed." : ""}`)) return;
    try {
      if (action === 'delete') {
        await apiFetch(`/admin/users/${userId}`, { method: "DELETE" });
      } else {
        await apiFetch(`/admin/users/${userId}/status`, {
          method: "PATCH", body: JSON.stringify({ action }),
        });
      }
      fetchUsers(tab, search);
      setProfile(null);
      toast(action === "delete" ? "User deleted." : action === "activate" ? "User reactivated." : "User suspended.", "success");
    } catch (e) { toast(e.message); }
  };

  if (profile) return (
    <div className="section-enter">
      <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:24 }}>
        <button onClick={() => setProfile(null)} style={{
          padding:"8px 18px", borderRadius:20, border:`1.5px solid ${PINK}`,
          background:"transparent", color:PINK, fontSize:11, fontWeight:700,
          cursor:"pointer", fontFamily:"inherit",
        }}>← Back to Users</button>
        <div className="page-title" style={{ margin:0 }}>User Profile</div>
      </div>
      <div className="panel">
        <div style={{ display:"flex", alignItems:"center", gap:16 }}>
          <div className="profile-avatar">{(profile.name || "?")[0]}</div>
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:TEXT }}>{profile.name}</div>
            <div style={{ fontSize:13, color:MUTED }}>{profile.email}</div>
            <div style={{ marginTop:8 }}><StatusBadge s={profile.status}/></div>
          </div>
        </div>
        <div className="profile-info-grid">
          {[["Borough / city", profile.city || "—"], ["Joined", profile.joined], ["Listings", profile.listings ?? 0], ["Reports against", profile.reports_against]].map(([k, v]) => (
            <div key={k} className="info-cell">
              <div className="k">{k}</div>
              <div className="v">{v}</div>
            </div>
          ))}
        </div>
        <div style={{ display:"flex", gap:10, marginTop:24 }}>
          <ActBtn label="Suspend User" color="#1565c0" onClick={() => handleAction(profile.user_id, 'suspend')} />
          <ActBtn label="Activate User" color="#388e3c" onClick={() => handleAction(profile.user_id, 'activate')} />
          <ActBtn label="Delete Account" color="#c62828" onClick={() => handleAction(profile.user_id, 'delete')} />
        </div>
      </div>
    </div>
  );

  return (
    <div className="section-enter">
      <div className="page-title">User Management</div>
      <div className="page-sub">View, search and manage all registered users</div>

      <div className="panel">
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
          <TabPills tabs={["All users","Suspended"]} active={tab} onChange={t => { setTab(t); setProfile(null); }} />
          <input className="search-field" style={{ width:280, margin:0 }}
            placeholder="Search name, email or borough…"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {loading ? <Loader /> : (
          <table className="dash-table">
            <thead><tr>
              {["#","Name","Email","Borough / city","Listings","Joined","Status","Actions"].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {users.length === 0 ? (
                <tr><td colSpan="8" style={{ textAlign:"center", color:MUTED, padding:30 }}>No users found.</td></tr>
              ) : users.map((u, i) => (
                <tr key={u.user_id}>
                  <td style={{ color:MUTED }}>{i + 1}</td>
                  <td className="fw">{u.name}</td>
                  <td style={{ color:MUTED }}>{u.email}</td>
                  <td>{u.city || "—"}</td>
                  <td>{u.listings ?? 0}</td>
                  <td style={{ color:MUTED }}>{u.joined}</td>
                  <td><StatusBadge s={u.status} /></td>
                  <td><div style={{ display:"flex", gap:6 }}>
                    <ActBtn label="View" color={PINK} onClick={() => setProfile(u)} />
                    {u.is_active
                      ? <ActBtn label="Suspend" color="#a86a14" onClick={() => handleAction(u.user_id, 'suspend')} />
                      : <ActBtn label="Reactivate" color="#2f7d5b" onClick={() => handleAction(u.user_id, 'activate')} />}
                    <ActBtn label="Delete" color="#c62828" onClick={() => handleAction(u.user_id, 'delete')} />
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* Listing management */
function SListings() {
  const [tab, setTab]           = useState("Lost Items");
  const [listings, setListings] = useState([]);
  const [loading, setLoading]   = useState(true);

  const fetchListings = async (t) => {
    setLoading(true);
    try {
      const type = t === "Lost Items" ? "lost" : "found";
      const data = await apiFetch(`/admin/listings?type=${type}`);
      setListings(data.listings || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { fetchListings(tab); }, [tab]);

  const handleRemove = async (type, id) => {
    if (!window.confirm("Remove this listing? The person who posted it will be notified.")) return;
    try {
      await apiFetch(`/admin/listings/${type}/${id}`, { method: "DELETE" });
      fetchListings(tab);
      toast("Listing removed.", "success");
    } catch (e) { toast(e.message); }
  };

  const handleResolve = async (type, id) => {
    try {
      await apiFetch(`/admin/listings/${type}/${id}`, {
        method: "PATCH", body: JSON.stringify({ status: "closed" }),
      });
      fetchListings(tab);
    } catch (e) { toast(e.message); }
  };

  return (
    <div className="section-enter">
      <div className="page-title">Listing Management</div>
      <div className="page-sub">Control all posted items — review, resolve or remove</div>

      <div className="panel">
        <div style={{ marginBottom:16 }}>
          <TabPills tabs={["Lost Items","Found Items"]} active={tab} onChange={setTab} />
        </div>
        {loading ? <Loader /> : (
          <table className="dash-table">
            <thead><tr>
              {["#","Item","Category","Posted by","Where","Date","Status","Actions"].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {listings.length === 0 ? (
                <tr><td colSpan="8" style={{ textAlign:"center", color:MUTED, padding:30 }}>No listings found.</td></tr>
              ) : listings.map((l, i) => (
                <tr key={l.id}>
                  <td style={{ color:MUTED }}>{i + 1}</td>
                  <td className="fw">{l.item_name}</td>
                  <td><span className="badge badge-pink">{l.category}</span></td>
                  <td>{l.user_name}</td>
                  <td style={{ color:MUTED }}>{[l.area, l.city].filter(Boolean).join(", ") || "—"}{l.postcode ? ` · ${l.postcode}` : ""}</td>
                  <td style={{ color:MUTED }}>{l.date}</td>
                  <td><StatusBadge s={l.status} /></td>
                  <td><div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                    <ActBtn label="Remove" color="#c62828" onClick={() => handleRemove(l.type, l.id)} />
                    {!["closed","returned"].includes(String(l.status).toLowerCase()) &&
                      <ActBtn label="Close" color="#46524d" onClick={() => handleResolve(l.type, l.id)} />}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* Reports and complaints */
function SReports() {
  const [tab, setTab]           = useState("Reported Listings");
  const [reports, setReports]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [selected, setSelected] = useState(null);

  const fetchReports = async (t) => {
    setLoading(true);
    try {
      const tabParam = t === "Reported Users" ? "users" : "listings";
      const data = await apiFetch(`/admin/reports?tab=${tabParam}`);
      setReports(data.reports || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { fetchReports(tab); }, [tab]);

  const handleReport = async (id, status) => {
    try {
      await apiFetch(`/admin/reports/${id}`, {
        method: "PATCH", body: JSON.stringify({ status, action_taken: status }),
      });
      setSelected(null);
      fetchReports(tab);
    } catch (e) { toast(e.message); }
  };

  const reasonColors = {
    "Fake":         { color:"#c62828", bg:"#ffebee" },
    "Scam":         { color:"#e65100", bg:"#fff3e0" },
    "Inappropriate":{ color:"#6a1b9a", bg:"#f3e5f5" },
    "Spam":         { color:"#1565c0", bg:"#e3f2fd" },
    "Duplicate":    { color:"#455a64", bg:"#eceff1" },
  };

  return (
    <div className="section-enter">
      <div className="page-title">Reports &amp; Complaints</div>
      <div className="page-sub">Safety system — click any report row to view the full description</div>

      <div className="panel">
        <div style={{ marginBottom:16 }}>
          <TabPills tabs={["Reported Listings","Reported Users"]} active={tab} onChange={t => { setSelected(null); setTab(t); }} />
        </div>
        {loading ? <Loader /> : (
          <table className="dash-table report-table">
            <thead><tr>
              {["#","Target","Reporter","Reason","Date","Status","Actions"].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {reports.length === 0 ? (
                <tr><td colSpan="7" style={{ textAlign:"center", color:MUTED, padding:30 }}>No reports found.</td></tr>
              ) : reports.map((r, i) => {
                const rc = reasonColors[r.reason] || { color:MUTED, bg:"#f5f5f5" };
                const preview = r.description?.trim()
                  ? (r.description.length > 48 ? `${r.description.slice(0, 48)}…` : r.description)
                  : "—";
                return (
                  <tr
                    key={r.report_id}
                    className={`report-row${selected?.report_id === r.report_id ? " report-row--active" : ""}`}
                    onClick={() => setSelected(r)}
                    title="Click to view full report"
                  >
                    <td style={{ color:MUTED }}>{i + 1}</td>
                    <td className="fw">
                      <div>{r.target_name}</div>
                      <div className="report-row-preview">{preview}</div>
                    </td>
                    <td>{r.reporter_name}</td>
                    <td><span className="reason-pill" style={{ color:rc.color, background:rc.bg, fontSize:10 }}>{r.reason}</span></td>
                    <td style={{ color:MUTED }}>{r.date}</td>
                    <td><StatusBadge s={r.status} /></td>
                    <td onClick={e => e.stopPropagation()}>
                      <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                        <ActBtn label="View" color={PINK} onClick={() => setSelected(r)} />
                        <ActBtn label="Reviewed" color="#388e3c" onClick={() => handleReport(r.report_id, "reviewed")} />
                        <ActBtn label="Dismiss" color="#f57c00" onClick={() => handleReport(r.report_id, "dismissed")} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ReportDetailModal
        report={selected}
        onClose={() => setSelected(null)}
        onReviewed={(id) => handleReport(id, "reviewed")}
        onDismiss={(id) => handleReport(id, "dismissed")}
      />
    </div>
  );
}

/* Matches */
function SMatches() {
  const [tab, setTab]           = useState("Suggested");
  const [matches, setMatches]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [generated, setGenerated] = useState(null);

  const tabMap = { "Suggested":"suggested", "Accepted":"accepted", "Returned":"completed", "Rejected":"flagged" };

  const fetchMatches = async (t) => {
    setLoading(true);
    setFetchError("");
    try {
      const data = await apiFetch(`/admin/matches?tab=${tabMap[t] || 'suggested'}`);
      setMatches(data.matches || []);
      setGenerated(data.generated || null);
    } catch (e) {
      console.error(e);
      setFetchError(e.message || "Could not load matches.");
      setMatches([]);
      setGenerated(null);
    }
    setLoading(false);
  };

  useEffect(() => { fetchMatches(tab); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleMatch = async (id, action) => {
    if (action === "complete" && !window.confirm("Mark this item as returned to its owner? Both people will be notified.")) return;
    try {
      const r = await apiFetch(`/admin/matches/${id}`, {
        method: "PATCH", body: JSON.stringify({ action }),
      });
      toast(r.message || "Done.", "success");
      fetchMatches(tab);
    } catch (e) { toast(e.message); }
  };

  const barColor = s => s > 75 ? "#388e3c" : s > 50 ? PINK : "#ef5350";
  const place = (city, area) => [area, city].filter(Boolean).join(", ") || "-";
  const colors = (value) => value || "-";

  return (
    <div className="section-enter">
      <div className="page-title">Matches System</div>
      <div className="page-sub">Suggestions are scored on category, colour, description, brand, borough, postcode area and dates</div>

      <div className="panel">
        <div style={{ marginBottom:16 }}>
          <TabPills tabs={["Suggested","Accepted","Returned","Rejected"]} active={tab} onChange={setTab} />
        </div>
        {fetchError && (
          <div style={{
            padding:14, marginBottom:16, borderRadius:10,
            background:"#ffebee", color:"#c62828", fontSize:12, fontWeight:600,
          }}>
            {fetchError}
          </div>
        )}
        {generated && (
          <div style={{
            display:"flex", gap:12, flexWrap:"wrap", alignItems:"center",
            marginBottom:16, padding:"10px 12px", borderRadius:10,
            background:PINK_LIGHT, color:TEXT, fontSize:11, fontWeight:700,
          }}>
            <span>Candidate pairs scanned: {generated.candidates}</span>
            <span>Suggestions generated: {generated.suggestions}</span>
            <span>Showing: {matches.length}</span>
          </div>
        )}
        {loading ? <Loader /> : (
          <table className="dash-table">
            <thead><tr>
              {["#","Lost Item","Matched Found Item","Match Evidence","Confidence","Date","Actions"].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {matches.length === 0 ? (
                <tr><td colSpan="7" style={{ textAlign:"center", color:MUTED, padding:30 }}>No matches found.</td></tr>
              ) : matches.map((m, i) => (
                <tr key={m.match_id}>
                  <td style={{ color:MUTED }}>{i + 1}</td>
                  <td className="fw">
                    {m.lost_item_name}
                    <div style={{ fontSize:10, color:MUTED, marginTop:4 }}>{m.lost_category || "-"}</div>
                    <div style={{ fontSize:10, color:MUTED }}>{colors(m.lost_colors)}</div>
                    <div style={{ fontSize:10, color:MUTED }}>{place(m.lost_city, m.lost_area)}{m.lost_postcode ? ` · ${m.lost_postcode}` : ""}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight:700 }}>{m.found_item_name}</div>
                    <div style={{ fontSize:10, color:MUTED, marginTop:4 }}>{m.found_category || "-"}</div>
                    <div style={{ fontSize:10, color:MUTED }}>{colors(m.found_colors)}</div>
                    <div style={{ fontSize:10, color:MUTED }}>{place(m.found_city, m.found_area)}{m.found_postcode ? ` · ${m.found_postcode}` : ""}</div>
                  </td>
                  <td style={{ maxWidth:260, whiteSpace:"normal" }}>
                    <div style={{ fontSize:11, fontWeight:700, color:TEXT, lineHeight:1.45 }}>
                      {m.notes || "Auto match suggestion"}
                    </div>
                    <div style={{ fontSize:10, color:MUTED, marginTop:6 }}>
                      Lost: {m.lost_date || "-"} | Found: {m.found_date || "-"}
                    </div>
                    {(m.lost_brand || m.found_brand) && (
                      <div style={{ fontSize:10, color:MUTED, marginTop:2 }}>
                        Brand: {m.lost_brand || "-"} / {m.found_brand || "-"}
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <div style={{ width:80, height:6, borderRadius:3, background:PINK_LIGHT }}>
                        <div style={{ width:`${m.score}%`, height:"100%", borderRadius:3, background:barColor(m.score), transition:"width 0.4s" }}/>
                      </div>
                      <span style={{ fontSize:11, fontWeight:700, color:barColor(m.score) }}>{m.score}%</span>
                    </div>
                  </td>
                  <td style={{ color:MUTED }}>{m.date}</td>
                  <td><div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                    {tab === "Suggested" ? (
                      <>
                        <ActBtn label="Accept" color="#388e3c" onClick={() => handleMatch(m.match_id, 'accept')} />
                        <ActBtn label="Reject" color="#c62828" onClick={() => handleMatch(m.match_id, 'reject')} />
                        <ActBtn label="Flag" color="#f57c00" onClick={() => handleMatch(m.match_id, 'flag')} />
                      </>
                    ) : tab === "Accepted" ? (
                      <>
                        {m.handover_confirmed ? <span className="badge badge-completed">Handover confirmed</span> : <span className="badge badge-pending">Awaiting handover</span>}
                        <ActBtn label="Mark returned" color="#2d5b9a" onClick={() => handleMatch(m.match_id, 'complete')} />
                      </>
                    ) : (
                      <StatusBadge s={tab === "Returned" ? "Completed" : "Rejected"} />
                    )}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
/* Claims */
function SClaims() {
  const [tab, setTab]         = useState("Pending Claims");
  const [claims, setClaims]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [fetchError, setFetchError] = useState("");

  const tabMap = { "Pending Claims":"pending", "Approved Claims":"approved", "Rejected Claims":"rejected" };

  const fetchClaims = async (t) => {
    setLoading(true);
    setFetchError("");
    try {
      const data = await apiFetch(`/admin/claims?tab=${tabMap[t] || 'pending'}`);
      setClaims(data.claims || []);
    } catch (e) {
      console.error(e);
      setFetchError(e.message || "Could not load claims.");
      setClaims([]);
    }
    setLoading(false);
  };

  useEffect(() => { fetchClaims(tab); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClaim = async (id, action, reason = '') => {
    try {
      await apiFetch(`/admin/claims/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action, rejection_reason: reason }),
      });
      setSelected(null);
      fetchClaims(tab);
      setRejectId(null);
      setRejectReason("");
      toast(action === "approve" ? "Claim approved — both people have been sent each other’s contact details." : "Claim rejected and the claimant notified.", "success");
    } catch (e) { toast(e.message); }
  };

  return (
    <div className="section-enter">
      <div className="page-title">Claims Management</div>
      <div className="page-sub">Approving a claim puts the owner and finder in touch — click a row to read the full proof</div>

      <div className="panel">
        <div style={{ marginBottom:16 }}>
          <TabPills tabs={["Pending Claims","Approved Claims","Rejected Claims"]} active={tab} onChange={setTab} />
        </div>
        {fetchError && (
          <div style={{
            padding:14, marginBottom:16, borderRadius:10,
            background:"#ffebee", color:"#c62828", fontSize:12, fontWeight:600,
          }}>
            {fetchError}
          </div>
        )}
        {loading ? <Loader /> : (
          <table className="dash-table report-table">
            <thead><tr>
              {["#","Item","Claimant","Proof Description","Date","Status","Actions"].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {claims.length === 0 ? (
                <tr><td colSpan="7" style={{ textAlign:"center", color:MUTED, padding:30 }}>No claims found.</td></tr>
              ) : claims.map((c, i) => {
                const preview = c.proof_description?.trim()
                  ? (c.proof_description.length > 48
                    ? `${c.proof_description.slice(0, 48)}…`
                    : c.proof_description)
                  : "—";
                return (
                <tr
                  key={c.claim_id}
                  className={`report-row${selected?.claim_id === c.claim_id ? " report-row--active" : ""}`}
                  onClick={() => setSelected(c)}
                  title="Click to view full claim"
                >
                  <td style={{ color:MUTED }}>{i + 1}</td>
                  <td className="fw">
                    {c.item_name || "—"}
                    <div style={{ fontSize:10, color:MUTED }}>{c.item_type} item</div>
                    <div className="report-row-preview">{preview}</div>
                  </td>
                  <td>{c.claimant_name}</td>
                  <td style={{ maxWidth:220, whiteSpace:"normal", fontSize:11, lineHeight:1.5 }}>
                    {c.proof_description || "—"}
                  </td>
                  <td style={{ color:MUTED, whiteSpace:"nowrap" }}>{c.date}</td>
                  <td><StatusBadge s={c.status} /></td>
                  <td onClick={e => e.stopPropagation()}>
                    <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                      <ActBtn label="View" color={PINK} onClick={() => setSelected(c)} />
                      {c.status === "pending" ? (
                        <>
                          <ActBtn label="Approve" color="#388e3c" onClick={() => handleClaim(c.claim_id, "approve")} />
                          <ActBtn label="Reject" color="#c62828" onClick={() => setRejectId(c.claim_id)} />
                        </>
                      ) : c.status === "rejected" && c.rejection_reason ? (
                        <span style={{ fontSize:10, color:"#c62828" }}>Reason: {c.rejection_reason}</span>
                      ) : (
                        <span style={{ fontSize:10, color:MUTED }}>—</span>
                      )}
                    </div>
                  </td>
                </tr>
              );})}
            </tbody>
          </table>
        )}
      </div>

      <ClaimDetailModal
        claim={selected}
        onClose={() => setSelected(null)}
        onApprove={(id) => handleClaim(id, "approve")}
        onReject={(c) => { setSelected(null); setRejectId(c.claim_id); }}
      />

      {rejectId && createPortal(
        <div className="report-modal-overlay" onClick={() => setRejectId(null)}>
          <div className="report-modal" style={{ width: "min(420px, 100%)" }} onClick={e => e.stopPropagation()}>
            <button type="button" className="report-modal-close" onClick={() => setRejectId(null)} aria-label="Close">×</button>
            <div className="report-modal-title" style={{ marginBottom: 12 }}>Rejection Reason</div>
            <div className="report-modal-meta" style={{ marginBottom: 16 }}>
              Explain why this claim is being rejected. The claimant will be notified.
            </div>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="Enter reason for rejection..."
              rows={4}
              style={{
                width: "100%", padding: 12, borderRadius: 10, border: `1.5px solid ${BORDER}`,
                fontSize: 12, fontFamily: "inherit", resize: "vertical",
                boxSizing: "border-box",
              }}
            />
            <div className="report-modal-footer" style={{ marginTop: 16 }}>
              <ActBtn label="Cancel" color={MUTED} onClick={() => { setRejectId(null); setRejectReason(""); }} />
              <ActBtn label="Reject Claim" color="#c62828"
                onClick={() => handleClaim(rejectId, "reject", rejectReason)}
                disabled={!rejectReason.trim()} />
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

/* Contact messages */
function SMessages() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [expanded, setExpanded] = useState(null);

  const fetchMessages = async () => {
    setLoading(true);
    try {
      const data = await apiFetch("/admin/messages");
      setMessages(data.messages || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { fetchMessages(); }, []);

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this message?")) return;
    try {
      await apiFetch(`/admin/messages/${id}`, { method: "DELETE" });
      fetchMessages();
    } catch (e) { toast(e.message); }
  };

  const handleMarkRead = async (id) => {
    try {
      await apiFetch(`/admin/messages/${id}/read`, { method: "PATCH" });
      setMessages(prev => prev.map(m => m.message_id === id ? { ...m, is_read: true } : m));
    } catch (e) { console.error(e); }
  };

  const unreadCount = messages.filter(m => !m.is_read).length;

  return (
    <div className="section-enter">
      <div className="page-title">Contact Messages</div>
      <div className="page-sub">
        Messages submitted via the Contact Us page
        {unreadCount > 0 && (
          <span style={{
            marginLeft:10, padding:"2px 10px", borderRadius:20,
            background:PINK, color:"#fff", fontSize:10, fontWeight:800,
          }}>{unreadCount} unread</span>
        )}
      </div>

      <div className="panel">
        {loading ? <Loader /> : messages.length === 0 ? (
          <div style={{ textAlign:"center", color:MUTED, padding:40, fontSize:13 }}>
            No messages yet. When users submit the contact form, messages will appear here.
          </div>
        ) : (
          <div>
            {messages.map((m) => {
              const isOpen = expanded === m.message_id;
              return (
                <div key={m.message_id} style={{
                  padding:"16px 20px", borderBottom:`1px solid ${BORDER}`,
                  background: isOpen ? "#fff5f8" : !m.is_read ? "#fef9fa" : "transparent",
                  transition: "background 0.2s",
                }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:12 }}>
                    <div style={{ flex:1, cursor:"pointer" }} onClick={() => {
                      setExpanded(isOpen ? null : m.message_id);
                      if (!m.is_read) handleMarkRead(m.message_id);
                    }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                        {!m.is_read && (
                          <span style={{
                            width:8, height:8, borderRadius:"50%", background:PINK,
                            display:"inline-block", flexShrink:0,
                          }} />
                        )}
                        <span style={{
                          padding:"2px 10px", borderRadius:8, fontSize:9, fontWeight:700,
                          color:PINK, background:PINK_LIGHT, textTransform:"uppercase",
                        }}>{m.subject || "General"}</span>
                        <span style={{ fontSize:10, color:MUTED }}>{m.date}</span>
                      </div>
                      <div style={{ fontSize:13, fontWeight: m.is_read ? 600 : 800, color:TEXT }}>
                        {m.sender_name}
                      </div>
                      <div style={{ fontSize:11, color:MUTED, marginTop:2 }}>
                        {m.sender_email}
                      </div>
                    </div>
                    <div style={{ display:"flex", gap:6, flexShrink:0 }}>
                      <ActBtn label={isOpen ? "Collapse" : "Read"} color={PINK}
                        onClick={() => {
                          setExpanded(isOpen ? null : m.message_id);
                          if (!m.is_read) handleMarkRead(m.message_id);
                        }} />
                      <ActBtn label="Delete" color="#c62828" onClick={() => handleDelete(m.message_id)} />
                    </div>
                  </div>
                  {isOpen && (
                    <div style={{
                      marginTop:14, padding:16, background:"#fff", borderRadius:12,
                      border:`1px solid ${BORDER}`, fontSize:12, lineHeight:1.7, color:TEXT,
                      whiteSpace:"pre-wrap",
                    }}>
                      {m.message}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* Sidebar nav config */
const NAV = [
  { id:"overview", label:"Overview",
    sub:[] },
  { id:"users", label:"User Management", 
    sub:[] },
  { id:"listings", label:"Listing Management", 
    sub:[] },
  { id:"claims", label:"Claims", 
    sub:[] },
  { id:"reports", label:"Reports / Complaints", 
    sub:[] },
  { id:"matches", label:"Matches System", 
    sub:[] },
  { id:"messages", label:"Contact Messages", 
    sub:[] },
];

const SECTIONS = {
  overview: <SOverview />,
  users:    <SUsers />,
  listings: <SListings />,
  claims:   <SClaims />,
  reports:  <SReports />,
  matches:  <SMatches />,
  messages: <SMessages />,
};

/* Root component */
export default function AdminDashboard({ adminName = "Admin", onLogout, onHome }) {
  const [active,   setActive]   = useState("overview");
  const [expanded, setExpanded] = useState("overview");

  // Notifications
  const [notifs, setNotifs]   = useState([]);
  const [nOpen,  setNOpen]    = useState(false);
  const nRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch("/admin/notifications");
        setNotifs(data.notifications || []);
      } catch (e) { console.error(e); }
    })();
  }, [active]); // refresh on section change

  useEffect(() => {
    const h = e => { if (nRef.current && !nRef.current.contains(e.target)) setNOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const unread = notifs.filter(n => !n.is_read).length;
  const dismissNotif = async (notifId) => {
  try {
    await apiFetch(`/admin/notifications/${notifId}`, { method: "DELETE" });
    setNotifs(prev => prev.filter(n => n.notification_id !== notifId));
  } catch (e) { 
    console.error(e); 
  }
};
  const markAllRead = async () => {
    setNotifs(prev => prev.map(n => ({ ...n, is_read: true })));
    try {
      await apiFetch("/admin/notifications/read", { method: "POST" });
    } catch (e) { console.error(e); }
  };

  const toggle = (id) => {
    setActive(id);
    setExpanded(exp => exp === id ? null : id);
  };

  return (
    <div className="dash-wrap">

      {/* Sidebar */}
      <aside className="dash-sidebar">
        <div className="sb-logo">
          <div className="sb-logo-text">Find<span>It</span></div>
          <div className="sb-logo-sub">London · Admin</div>
        </div>

        <div className="sb-section-label">Main Menu</div>

        {NAV.map(item => (
          <div key={item.id}>
            <div className={`sb-item${active === item.id ? " active" : ""}`}
              onClick={() => toggle(item.id)}>
              <span className="sb-item-icon">{item.icon}</span>
              <span className="sb-item-label">{item.label}</span>
              <span className="sb-item-arrow" style={{
                transform: expanded === item.id ? "rotate(180deg)" : "rotate(0)",
                transition: "transform 0.2s",
              }}>▾</span>
            </div>
            {expanded === item.id && (
              <div className="sb-sub">
                {item.sub.map(s => (
                  <div key={s} className="sb-sub-item">{s}</div>
                ))}
              </div>
            )}
          </div>
        ))}

        <div style={{ flex:1 }}/>
        <div className="sb-promo">
          <div className="sb-promo-title">Moderator tip</div>
          <div className="sb-promo-desc">Check claim proof carefully before approving — approval shares contact details.</div>
        </div>
        <div style={{ padding:"0 16px 14px", fontSize:9, color:MUTED, textAlign:"center", lineHeight:1.6 }}>
          FindIt London · Admin<br/>
          © {new Date().getFullYear()}
        </div>
      </aside>

      {/* Main */}
      <div className="dash-main">

        <header className="dash-topbar">
          <div className="topbar-title">
            <h1>{NAV.find(n => n.id === active)?.label || "Dashboard"}</h1>
            <p>FindIt London moderation</p>
          </div>

          {/* Notification bell */}
    <div ref={nRef} style={{ position: "relative" }}>
      <div className="topbar-notif" onClick={() => setNOpen(o => !o)}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-label="Notifications">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>
        </svg>
        {unread > 0 && <span className="topbar-notif-badge">{unread}</span>}
      </div>

      {nOpen && (
        <div style={{
          position: "absolute", top: 40, right: 0, width: 340, maxHeight: 400,
          background: "#fff", borderRadius: 16, boxShadow: "0 12px 40px rgba(0,0,0,0.15)",
          border: `1px solid ${BORDER}`, zIndex: 500, overflow: "hidden",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 18px", borderBottom: `1px solid ${BORDER}` }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: TEXT }}>Notifications</span>
            <button onClick={markAllRead} style={{
              background: "none", border: "none", color: PINK, fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
            }}>Mark all read</button>
          </div>

          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            {notifs.length === 0 ? (
              <div style={{ padding: 30, textAlign: "center", color: MUTED, fontSize: 12 }}>No notifications yet</div>
            ) : (
              notifs.map(n => (
                <div key={n.notification_id} style={{
                  padding: "12px 18px",
                  borderBottom: `1px solid ${BORDER}`,
                  background: n.is_read ? "transparent" : "#fff5f8",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                }}>
                  {/* Handover notifications get a green left border */}
                  <div style={{
                    flex: 1,
                    borderLeft: n.related_entity === "handover"
                      ? "3px solid #388e3c"
                      : n.is_read ? "3px solid transparent" : `3px solid ${PINK}`,
                    paddingLeft: 10,
                  }}>
                    <div style={{ fontSize: 12, color: TEXT, lineHeight: 1.5 }}>
                      {n.message}
                    </div>
                    <div style={{ fontSize: 10, color: MUTED, marginTop: 4 }}>
                      {formatDateTime(n.created_at)}
                      {n.related_entity === "handover" && (
                        <span style={{
                          marginLeft: 8, background: "#e8f5e9", color: "#388e3c",
                          padding: "1px 7px", borderRadius: 10, fontWeight: 700,
                        }}>
                          HANDOVER
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Dismiss button */}
                  <button
                    onClick={() => dismissNotif(n.notification_id)}
                    title="Dismiss"
                    style={{
                      background: "none", border: "none", color: MUTED,
                      fontSize: 16, cursor: "pointer", padding: "0 2px",
                      lineHeight: 1, flexShrink: 0,
                    }}
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>

    {/* User Details */}
    <div className="topbar-avatar">{adminName[0]}</div>
    <div className="topbar-user">
      <div className="topbar-user-name">{adminName}</div>
      <div className="topbar-user-role">Admin</div>
    </div>

    {onHome && (
      <button className="topbar-logout" onClick={onHome} style={{ marginRight: 6 }}>View site</button>
    )}
    {onLogout && (
      <button className="topbar-logout" onClick={onLogout}>Log out</button>
    )}
        </header>

        <main className="dash-content" key={active}>
          {SECTIONS[active]}
        </main>
        <Toasts />
      </div>
    </div>
  );
}
