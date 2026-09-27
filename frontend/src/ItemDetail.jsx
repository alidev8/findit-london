import { useState, useEffect } from "react";
import { SelectField } from "./FormFields";
import "./ItemDetail.css";
import { apiFetch, assetUrl } from "./Api";
import { formatDate, formatReward, placeLabel, statusMeta } from "./uk";
import { ItemIcon } from './Icons';

function fmtDate(d) {
  return formatDate(d, { month: "long" });
}

function getInitials(name = "") {
  return name.trim().split(" ").filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "?";
}

/* Item detail page */
export default function ItemDetail({ itemType, itemId, onBack, user, onLogin }) {
  const [item,    setItem]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState("");
  const [mainImg, setMainImg] = useState(0);
  const [imageViewerOpen, setImageViewerOpen] = useState(false);

  // Modal state
  const [modal,       setModal]       = useState(null); // 'claim' | 'sighting' | 'report' | 'report-user'
  const [modalMsg,    setModalMsg]    = useState("");
  const [modalLoc,    setModalLoc]    = useState("");
  const [reportReason, setReportReason] = useState("fake");
  const [userReportReason, setUserReportReason] = useState("inappropriate");
  const [submitting,  setSubmitting]  = useState(false);
  const [successMsg,  setSuccessMsg]  = useState("");
  const [modalError,  setModalError]  = useState("");
  const [claimDone,   setClaimDone]   = useState(false);
  const [sightDone,   setSightDone]   = useState(false);
  const [reportDone,  setReportDone]  = useState(false);
  const [reportUserDone, setReportUserDone] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await apiFetch(`/items/detail/${itemType}/${itemId}`);
        setItem(data.item);
      } catch (e) {
        setError(e.message);
      }
      setLoading(false);
    })();
  }, [itemType, itemId]);

  const openModal = (type) => {
    setModal(type);
    setModalError("");
    setModalMsg("");
    setModalLoc("");
    if (type === "report") setReportReason("fake");
    if (type === "report-user") setUserReportReason("inappropriate");
  };

  // Submit claim, sighting, or report
  const handleSubmit = async () => {
    if (modal === "report") {
      if (!modalMsg.trim()) return;
      setSubmitting(true);
      try {
        const entity_type = item.type === "lost" ? "lost_item" : "found_item";
        const data = await apiFetch(`/items/report`, {
          method: "POST",
          body: JSON.stringify({
            entity_type,
            entity_id: item.id,
            reason: reportReason,
            description: modalMsg,
          }),
        });
        setSuccessMsg(data.message);
        setReportDone(true);
        setModal(null);
        setModalMsg("");
      } catch (e) {
        setModalError(e.message);
      }
      setSubmitting(false);
      return;
    }

    if (modal === "report-user") {
      if (!modalMsg.trim()) return;
      setSubmitting(true);
      try {
        const data = await apiFetch(`/items/report`, {
          method: "POST",
          body: JSON.stringify({
            entity_type: "user",
            entity_id: item.reporter_id,
            reason: userReportReason,
            description: modalMsg,
          }),
        });
        setSuccessMsg(data.message);
        setReportUserDone(true);
        setModal(null);
        setModalMsg("");
      } catch (e) {
        setModalError(e.message);
      }
      setSubmitting(false);
      return;
    }

    if (!modalMsg.trim()) return;
    setSubmitting(true);
    try {
      if (modal === "claim") {
        const data = await apiFetch(`/items/detail/${itemType}/${itemId}/claim`, {
          method: "POST",
          body: JSON.stringify({ message: modalMsg }),
        });
        setSuccessMsg(data.message || "Claim submitted. Check Admin → Claims Management.");
        setClaimDone(true);
      } else {
        const data = await apiFetch(`/items/detail/${itemType}/${itemId}/sighting`, {
          method: "POST",
          body: JSON.stringify({ message: modalMsg, sighting_location: modalLoc }),
        });
        setSuccessMsg(data.message);
        setSightDone(true);
      }
      setModal(null);
      setModalMsg("");
      setModalLoc("");
    } catch (e) {
      setModalError(e.message);
    }
    setSubmitting(false);
  };

  const isOwner = user && item && item.reporter_id && user.user_id === item.reporter_id;
  const status = statusMeta(item?.status);
  const isClosed = item && status.tone !== "open";
  const isAdmin = user?.role === "admin";

  const REPORT_REASONS = [
    { value: "fake",          label: "Fake / Fraudulent" },
    { value: "spam",          label: "Spam" },
    { value: "inappropriate", label: "Inappropriate Content" },
    { value: "duplicate",     label: "Duplicate Listing" },
  ];

  const USER_REPORT_REASONS = [
    { value: "fake",          label: "Fake / Fraudulent Account" },
    { value: "spam",          label: "Spam" },
    { value: "inappropriate", label: "Harassment / Inappropriate" },
    { value: "duplicate",     label: "Duplicate Account" },
  ];

  const closeImageViewer = () => setImageViewerOpen(false);
  const openImageViewer = () => {
    if (item.images && item.images.length > 0) {
      setImageViewerOpen(true);
    }
  };

  return (
    <div className="id-page">
      {/* Top bar */}
      <div className="id-topbar">
        <button className="id-back-btn" onClick={onBack}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
          Back
        </button>
        <span className="id-topbar-title">
          {item ? item.item_name : "Item Detail"}
        </span>
      </div>

      {/* Loading */}
      {loading && (
        <div className="id-skeleton">
          <div className="id-sk-box" style={{ aspectRatio: "4/3" }}/>
          <div>
            <div className="id-sk-box" style={{ height: 28, width: "60%", marginBottom: 12 }}/>
            <div className="id-sk-box" style={{ height: 36, width: "90%", marginBottom: 18 }}/>
            <div className="id-sk-box" style={{ height: 120, marginBottom: 14 }}/>
            <div className="id-sk-box" style={{ height: 60, marginBottom: 14 }}/>
            <div className="id-sk-box" style={{ height: 50 }}/>
          </div>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div style={{ maxWidth: 600, margin: "60px auto", textAlign: "center" }}>
          <div className="alert alert--error">{error}</div>
          <button className="id-back-btn" onClick={onBack}>Go Back</button>
        </div>
      )}

      {/* Item loaded */}
      {!loading && !error && item && (
        <div className="id-container">
          {/* Left: Gallery */}
          <div className="id-gallery">
            <div className="id-main-img-wrap id-image-zoom-trigger" onClick={openImageViewer} role="button" tabIndex={0}>
              {item.images && item.images.length > 0 ? (
                <img
                  src={`${assetUrl(item.images[mainImg]?.image_url)}`}
                  alt={item.item_name}
                  className="id-main-img"
                  key={mainImg}
                  onClick={openImageViewer}
                  onError={e => { e.target.style.display = "none"; }}
                />
              ) : (
                <div className="id-img-placeholder"><ItemIcon size={72} /></div>
              )}
            </div>
            {item.images && item.images.length > 1 && (
              <div className="id-thumbs">
                {item.images.map((img, i) => (
                  <div
                    key={i}
                    className={`id-thumb ${i === mainImg ? "active" : ""}`}
                    onClick={() => setMainImg(i)}
                  >
                    <img src={assetUrl(img.image_url)} alt={`thumb ${i + 1}`}/>
                  </div>
                ))}
              </div>
            )}

            {/* Reporter + actions under image */}
            <div className="id-image-meta">
              <div className="id-reporter">
                <div className="id-reporter-avatar">
                  {getInitials(item.reporter_name)}
                </div>
                <div>
                  <div className="id-reporter-name">{item.reporter_name}</div>
                  <div className="id-reporter-sub">
                    Reported on {fmtDate(item.created_at)}
                  </div>
                </div>
              </div>

              {isClosed ? (
                <div className={`id-status-banner id-status-banner--${status.tone === "matched" ? "matched" : "done"}`}>
                  <div>
                    <strong>
                      {status.tone === "matched" ? "Match found" : status.tone === "done" ? "Returned to its owner" : "This report is closed"}
                    </strong>
                    <span>
                      {status.tone === "matched"
                        ? "We have put the owner and finder in touch to arrange a handover."
                        : status.tone === "done"
                          ? "This item has been reunited with its owner. Thank you, London!"
                          : "The person who posted this has closed it."}
                    </span>
                  </div>
                </div>
              ) : isAdmin ? (
                <div className="id-success">You are viewing this as an admin.</div>
              ) : user ? (
                !isOwner ? (
                  <div className="id-actions">
                    <button
                      className="id-action-btn id-btn-claim"
                      disabled={claimDone}
                      onClick={() => openModal("claim")}
                    >
                      {claimDone
                        ? "Claim Submitted"
                        : item.type === "found"
                          ? "This is mine"
                          : "I have this item"}
                    </button>
                    {item.type === "lost" && (
                      <button
                        className="id-action-btn id-btn-sighting"
                        disabled={sightDone}
                        onClick={() => openModal("sighting")}
                      >
                        {sightDone ? "Sighting reported" : "I've seen it"}
                      </button>
                    )}
                    <div className="id-report-actions">
                      <button
                        className="id-action-btn id-btn-report"
                        disabled={reportDone}
                        onClick={() => openModal("report")}
                      >
                        {reportDone ? "Reported" : "Report listing"}
                      </button>
                      <button
                        className="id-action-btn id-btn-report-user"
                        disabled={reportUserDone}
                        onClick={() => openModal("report-user")}
                      >
                        {reportUserDone ? "User reported" : "Report user"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="id-success">This is your listing.</div>
                )
              ) : (
                <div className="id-login-hint">
                  <button type="button" className="btn btn-found" style={{ padding: "10px 20px", fontSize: 14 }} onClick={onLogin}>
                    Sign in to claim or report a sighting
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Info */}
          <div className="id-info">
            {/* Badges */}
            <div className="id-badges">
              <span className={`id-type-badge id-type-badge--${item.type}`}>
                {item.type === "lost" ? "Lost" : "Found"}
              </span>
              <span className={`pill pill--${status.tone}`}>{status.label}</span>
              <span className="id-cat-badge">{item.category}</span>
            </div>

            {/* Title */}
            <h1 className="id-title">{item.item_name}</h1>

            {/* Success message */}
            {successMsg && (
              <div className="id-success">✓ {successMsg}</div>
            )}

            <div className="id-sections-grid">
              {/* Details grid */}
              <div className="id-card-tile id-detail-card">
                <div className="id-detail-label">Details</div>
                <div className="id-detail-grid">
                  {item.brand && (
                    <div className="id-detail-item">
                      <span className="id-detail-k">Brand</span>
                      <span className="id-detail-v">{item.brand}</span>
                    </div>
                  )}
                  {item.size && (
                    <div className="id-detail-item">
                      <span className="id-detail-k">Size</span>
                      <span className="id-detail-v">{item.size}</span>
                    </div>
                  )}
                  {item.serial_number && (
                    <div className="id-detail-item">
                      <span className="id-detail-k">Serial Number</span>
                      <span className="id-detail-v">{item.serial_number}</span>
                    </div>
                  )}
                  <div className="id-detail-item">
                    <span className="id-detail-k">Date {item.type === "lost" ? "Lost" : "Found"}</span>
                    <span className="id-detail-v">{fmtDate(item.date)}</span>
                  </div>
                  {item.time && (
                    <div className="id-detail-item">
                      <span className="id-detail-k">Time</span>
                      <span className="id-detail-v">{item.time}</span>
                    </div>
                  )}
                  {item.current_storage_location && (
                    <div className="id-detail-item">
                      <span className="id-detail-k">Where it is now</span>
                      <span className="id-detail-v">{item.current_storage_location}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Colors */}
              {item.colors && item.colors.length > 0 && (
                <div className="id-card-tile id-color-card">
                  <div className="id-detail-label">Colours</div>
                  <div className="id-colors">
                    {item.colors.map(c => (
                      <span key={c} className="id-color-chip">{c}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Description */}
              {item.description && (
                <div className="id-card-tile id-description-card">
                  <div className="id-detail-label">Description</div>
                  <p className="id-desc">{item.description}</p>
                </div>
              )}

              {/* Location */}
              {(item.city || item.area || item.postcode) && (
                <div className="id-card-tile id-loc-card">
                  <div className="id-loc-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
                    </svg>
                  </div>
                  <div>
                    <div className="id-loc-text">{placeLabel(item)}</div>
                    <div className="id-loc-sub">
                      {item.postcode ? `${item.postcode} · ` : ""}{item.type === "lost" ? "Where it was lost" : "Where it was found"}
                    </div>
                  </div>
                </div>
              )}

              {/* Reward */}
              {item.type === "lost" && item.reward_offered && (
                <div className="id-card-tile id-reward-card">
                  <div className="id-reward">
                    <div>
                      <div className="id-reward-amount">{formatReward(item.reward_offered)}</div>
                      <div style={{ fontSize: 13, fontWeight: 500, opacity: 0.8, marginTop: 2 }}>
                        Reward offered by the owner for its safe return
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Fullscreen image viewer */}
      {imageViewerOpen && item.images && item.images.length > 0 && (
        <div className="id-image-viewer" onClick={closeImageViewer}>
          <button
            type="button"
            className="id-image-viewer-close"
            onClick={closeImageViewer}
            aria-label="Close image viewer"
          >
            ×
          </button>
          <img
            className="id-image-viewer-media"
            src={`${assetUrl(item.images[mainImg]?.image_url)}`}
            alt={item.item_name}
            onClick={e => e.stopPropagation()}
          />
        </div>
      )}

      {/* Modal */}
      {modal && (
        <div className="id-modal-overlay" onClick={() => setModal(null)}>
          <div className="id-modal" onClick={e => e.stopPropagation()}>
            {modal === "claim" ? (
              <>
                <div className="id-modal-title">
                  {item.type === "found" ? "Claim This Item" : "Claim This Lost Item"}
                </div>
                <div className="id-modal-sub">
                  {item.type === "found"
                    ? "Tell us something only the owner would know — marks, stickers, what's inside. Our team checks it before putting you in touch with the finder."
                    : "Tell us where you found it and describe it so we can confirm it's the same item. Our team checks it before putting you in touch with the owner."}
                </div>
                <div className="id-modal-field">
                  <label className="id-modal-label">Your proof / description</label>
                  <textarea
                    value={modalMsg}
                    onChange={e => setModalMsg(e.target.value)}
                    placeholder="e.g. Brown leather wallet with a scratch on the corner, contains my Monzo card and an Oyster card…"
                  />
                </div>
              </>
            ) : modal === "sighting" ? (
              <>
                <div className="id-modal-title">I Saw This Item</div>
                <div className="id-modal-sub">
                  Tell us where and when you saw it. We'll pass this on to the owner straight away.
                </div>
                <div className="id-modal-field">
                  <label className="id-modal-label">Where did you see it?</label>
                  <input
                    type="text"
                    value={modalLoc}
                    onChange={e => setModalLoc(e.target.value)}
                    placeholder="e.g. Oxford Circus station, Victoria line platform"
                  />
                </div>
                <div className="id-modal-field">
                  <label className="id-modal-label">Details</label>
                  <textarea
                    value={modalMsg}
                    onChange={e => setModalMsg(e.target.value)}
                    placeholder="e.g. I saw a phone like this handed in at a café on Oxford Street yesterday around 5pm…"
                  />
                </div>
              </>
            ) : modal === "report-user" ? (
              <>
                <div className="id-modal-title">Report This User</div>
                <div className="id-modal-sub">
                  Flag <strong>{item.reporter_name}</strong> for review. Our moderators will look into it.
                </div>
                <div className="id-modal-field">
                  <SelectField
                    label="Reason"
                    name="userReportReason"
                    value={userReportReason}
                    onChange={e => setUserReportReason(e.target.value)}
                    options={USER_REPORT_REASONS}
                  />
                </div>
                <div className="id-modal-field">
                  <label className="id-modal-label">Description (required)</label>
                  <textarea
                    value={modalMsg}
                    onChange={e => setModalMsg(e.target.value)}
                    placeholder="Describe what this user did (harassment, fake listings, scams, etc.)..."
                  />
                </div>
              </>
            ) : (
              <>
                <div className="id-modal-title">Report This Listing</div>
                <div className="id-modal-sub">
                  Tell us what's wrong with this listing. Our moderators will review it.
                </div>
                <div className="id-modal-field">
                  <SelectField
                    label="Reason"
                    name="reportReason"
                    value={reportReason}
                    onChange={e => setReportReason(e.target.value)}
                    options={REPORT_REASONS}
                  />
                </div>
                <div className="id-modal-field">
                  <label className="id-modal-label">Description (required)</label>
                  <textarea
                    value={modalMsg}
                    onChange={e => setModalMsg(e.target.value)}
                    placeholder="Explain what's wrong with this listing..."
                  />
                </div>
              </>
            )}
            {modalError && <div className="alert alert--error">{modalError}</div>}
            <div className="id-modal-btns">
              <button className="id-modal-cancel" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button
                className={`id-modal-submit${modal === "report" || modal === "report-user" ? " id-modal-submit--danger" : ""}`}
                disabled={submitting || !modalMsg.trim()}
                onClick={handleSubmit}
              >
                {submitting ? "Sending…" : "Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}