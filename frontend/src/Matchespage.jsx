/* My Matches: confirmed matches and approved claims, with handover confirmation */
import { useState, useEffect } from "react";

import { apiFetch, assetUrl } from "./Api";
import { formatDate } from "./uk";
import { ItemIcon, LinkIcon } from "./Icons";

const fmtDate = (d) => formatDate(d);

/* Single match card */
function MatchCard({ match }) {
  const [done,    setDone]    = useState(!!match.handover_notified);
  const [loading, setLoading] = useState(false);
  const [msg,     setMsg]     = useState("");


  // The "other person" from the logged-in user's perspective
  const isLostOwner  = match.my_role === "lost_owner";
  const otherName    = isLostOwner ? match.found_user_name  : match.lost_user_name;
  const otherEmail   = isLostOwner ? match.found_user_email : match.lost_user_email;
  const otherRole    = isLostOwner ? "Finder"               : "Item Owner";
  const myItemName   = isLostOwner ? match.lost_item_name   : match.found_item_name;
  const theirItemName = isLostOwner ? match.found_item_name : match.lost_item_name;
  const myImage      = isLostOwner
    ? assetUrl(match.lost_image)
    : assetUrl(match.found_image);
  const completed    = match.status === "completed";

  const handleHandover = async () => {
    if (!window.confirm("Confirm the item has been handed over? Our team will then mark it as returned.")) return;
    setLoading(true); setMsg("");
    try {
      await apiFetch(`/matches/${match.match_id}/handover`, { method: "POST" });
      setDone(true);
      setMsg("✓ Thanks! Our team has been told and will mark it as returned.");
    } catch (e) {
      setMsg("✗ " + e.message);
    }
    setLoading(false);
  };

  return (
    <div style={{
      background: "#fff",
      border: "1px solid #e5e9e6",
      borderRadius: 16,
      padding: "20px 22px",
      marginBottom: 16,
      position: "relative",
      overflow: "hidden",
    }}>
      {/* Confirmed badge */}
      <div style={{ position: "absolute", top: 16, right: 16 }}>
        <span className={`pill ${completed ? "pill--done" : "pill--open"}`}>{completed ? "Returned" : "Match confirmed"}</span>
      </div>

      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        {/* Item image */}
        <div style={{
          width: 70, height: 70, borderRadius: 12, flexShrink: 0,
          background: "#f4f5f2", overflow: "hidden",
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "rgba(31, 111, 84, 0.45)",
        }}>
          {myImage
            ? <img src={myImage} alt={myItemName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            : <ItemIcon size={26} />
          }
        </div>

        {/* Main content */}
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#17211d", marginBottom: 4 }}>
            {myItemName}
          </div>
          <div style={{ fontSize: 12, color: "#76827d", marginBottom: 12 }}>
            Matched with: <strong style={{ color: "#1f6f54" }}>{theirItemName}</strong>
            {" · "} {fmtDate(match.match_date)}
            {match.similarity_score != null && (
              <span style={{ marginLeft: 6, background: "#fbece4", color: "#bb5430", padding: "1px 8px", borderRadius: 10, fontSize: 10, fontWeight: 700 }}>
                {Math.round(match.similarity_score)}% match
              </span>
            )}
          </div>

          {/* Contact card */}
          <div style={{
            background: "#f4f7f5",
            border: "1px solid #e5e9e6",
            borderRadius: 12,
            padding: "12px 16px",
            marginBottom: 14,
          }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#76827d", letterSpacing: 1, marginBottom: 6, textTransform: "uppercase" }}>
              {otherRole} Contact
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#17211d" }}>{otherName}</div>
            <a href={`mailto:${otherEmail}`} style={{
              fontSize: 13, color: "#1f6f54", fontWeight: 600,
              textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5, marginTop: 4,
            }}>
              ✉ {otherEmail}
            </a>
          </div>

          {/* Handover button */}
          {completed ? (
            <div style={{ fontSize: 13, fontWeight: 600, color: "#2d5b9a" }}>This item has been returned. Thank you!</div>
          ) : done ? (
            <div style={{
              fontSize: 12, fontWeight: 700, color: "#1f6f54",
              background: "#e7f2ec", padding: "8px 14px", borderRadius: 10, display: "inline-block",
            }}>
              ✓ Handover confirmed — waiting for our team to close it
            </div>
          ) : (
            <button
              onClick={handleHandover}
              disabled={loading}
              style={{
                background: loading ? "#ccc" : "#1f6f54",
                color: "#fff",
                border: "none",
                borderRadius: 10,
                padding: "9px 20px",
                fontSize: 12,
                fontWeight: 700,
                cursor: loading ? "not-allowed" : "pointer",
                letterSpacing: 0.5,
                transition: "background 0.2s",
              }}
            >
              {loading ? "Sending…" : "Handover complete"}
            </button>
          )}

          {msg && (
            <div style={{
              marginTop: 8, fontSize: 12, fontWeight: 600,
              color: msg.startsWith("✓") ? "#1f6f54" : "#b42318",
            }}>
              {msg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* Main MatchesPage */
export default function MatchesPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true); setError("");
      try {
        const data = await apiFetch("/matches/mine");
        setMatches(data.matches || []);
      } catch (e) {
        setError(e.message);
      }
      setLoading(false);
    })();
  }, []);

  return (
    <div className="db-content db-fade">
      <div className="db-card">
        <div className="db-card-header">
          <div className="db-card-title">My Matches</div>
          <div style={{ fontSize: 11, color: "#76827d", fontWeight: 600 }}>
            Contact the other person by email and meet somewhere public and busy — a staffed station, café or library.
          </div>
        </div>

        {loading && (
          <div style={{ padding: "32px 0", textAlign: "center", color: "#76827d", fontSize: 13 }}>
            Loading matches…
          </div>
        )}

        {!loading && error && (
          <div style={{ color: "#b42318", fontSize: 13, padding: "16px 0" }}>⚠ {error}</div>
        )}

        {!loading && !error && matches.length === 0 && (
          <div className="db-empty" style={{ padding: "40px 0" }}>
            <div style={{ marginBottom: 12, color: "#1f6f54", opacity: 0.5 }}><LinkIcon /></div>
            <div style={{ fontWeight: 700, color: "#17211d", marginBottom: 6 }}>No confirmed matches yet</div>
            <div style={{ fontSize: 12, color: "#76827d" }}>
              When our team confirms a match for one of your items, it will appear here with the other person's contact details.
            </div>
          </div>
        )}

        {!loading && !error && matches.length > 0 && (
          <div style={{ marginTop: 4 }}>
            {matches.map(m => (
              <MatchCard key={m.match_id} match={m} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

