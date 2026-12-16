"use client";

import { useEffect, useRef, useState } from "react";

function formatLocalDateTime(iso) {
  if (!iso) return "Unknown time";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function EvidenceModal({ event, onClose, onUpdated }) {
  const [flagged, setFlagged] = useState(Boolean(event?.flagged));
  const [note, setNote] = useState(event?.review_note || "");
  const [tab, setTab] = useState(event?.has_video ? "video" : "image");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [error, setError] = useState("");
  const closeBtnRef = useRef(null);

  useEffect(() => {
    setFlagged(Boolean(event?.flagged));
    setNote(event?.review_note || "");
    setTab(event?.has_video ? "video" : "image");
    setSaveMsg("");
    setError("");
  }, [event]);

  useEffect(() => {
    if (!event) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [event, onClose]);

  if (!event) return null;

  async function persistReview(nextFlagged, nextNote) {
    setSaving(true);
    setError("");
    setSaveMsg("");
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flagged: nextFlagged,
          review_note: nextNote,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Failed to save review");
        setSaving(false);
        return;
      }
      onUpdated(json.event);
      setSaveMsg("Saved");
    } catch {
      setError("Network error while saving review");
    } finally {
      setSaving(false);
    }
  }

  function handleToggleFlag() {
    const next = !flagged;
    setFlagged(next);
    persistReview(next, note);
  }

  function handleSaveNote(e) {
    e.preventDefault();
    persistReview(flagged, note);
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="evidence-title"
      >
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 id="evidence-title" className="panel-title" style={{ fontSize: 17 }}>
                Alert Evidence <span className="mono">#{event.id}</span>
              </h2>
              <span className={`pill ${flagged ? "pill-red" : "pill-amber"}`}>
                {flagged ? "FLAGGED" : "PHONE_USE"}
              </span>
            </div>
            <div className="panel-sub mono" style={{ marginTop: 3 }}>
              {formatLocalDateTime(event.timestamp_iso)}
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close evidence viewer"
          >
            Close (Esc)
          </button>
        </div>

        <div className="modal-grid">
          <div>
            <div className="tabs" role="tablist" aria-label="Evidence media">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "video"}
                className={`btn btn-sm ${tab === "video" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setTab("video")}
              >
                10s Clip (.mp4)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "image"}
                className={`btn btn-sm ${tab === "image" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setTab("image")}
              >
                Screenshot (.jpg)
              </button>
            </div>

            {tab === "video" ? (
              event.has_video ? (
                <video
                  key={event.video_url}
                  className="evidence-media"
                  controls
                  playsInline
                  preload="metadata"
                  src={event.video_url}
                />
              ) : (
                <div className="empty-box">
                  No H.264 video clip found for event #{event.id}.
                </div>
              )
            ) : event.has_screenshot ? (
              <img
                src={event.screenshot_url}
                alt={`Screenshot for phone alert #${event.id}`}
                className="evidence-media"
              />
            ) : (
              <div className="empty-box">
                No screenshot found for event #{event.id}.
              </div>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              {event.has_video && (
                <a
                  href={`${event.video_url}?download=1`}
                  download={`event_${event.id}.mp4`}
                  className="btn btn-sm"
                >
                  Download Clip (.mp4)
                </a>
              )}
              {event.has_screenshot && (
                <a
                  href={`${event.screenshot_url}?download=1`}
                  download={`event_${event.id}.jpg`}
                  className="btn btn-sm"
                >
                  Download Screenshot (.jpg)
                </a>
              )}
            </div>
          </div>

          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            <div
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "var(--radius-md)",
                padding: 12,
                display: "grid",
                gap: 6,
                fontSize: 13,
              }}
            >
              <div>
                <span className="label" style={{ marginBottom: 1 }}>Employee</span>
                <strong>{event.employee_name}</strong>{" "}
                <span className="mono" style={{ color: "var(--text-secondary)" }}>
                  ({event.employee_id})
                </span>
              </div>
              <div>
                <span className="label" style={{ marginBottom: 1 }}>YOLO Track ID</span>
                <span className="mono">#{event.person_id}</span>
              </div>
              {event.confidence !== null && event.confidence !== undefined && (
                <div>
                  <span className="label" style={{ marginBottom: 1 }}>Detection Confidence</span>
                  <span className="mono">{(Number(event.confidence) * 100).toFixed(1)}%</span>
                </div>
              )}
              {event.session_id && (
                <div>
                  <span className="label" style={{ marginBottom: 1 }}>Camera Session</span>
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                    {event.session_id}
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                className={`btn ${flagged ? "btn-danger" : "btn-primary"}`}
                onClick={handleToggleFlag}
                disabled={saving}
              >
                {flagged ? "Unflag Alert" : "Flag Alert"}
              </button>
              {saveMsg && <span className="banner-ok">{saveMsg}</span>}
            </div>

            {error && (
              <div className="banner-error" style={{ marginBottom: 0 }} role="alert">
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSaveNote} style={{ display: "grid", gap: 8 }}>
              <label htmlFor="review-note" className="label" style={{ marginBottom: 0 }}>
                Security Review Note
              </label>
              <textarea
                id="review-note"
                className="textarea"
                rows={4}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add incident verification note, badge check, or escalation details..."
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {note.length}/1000
                </span>
                <button type="submit" className="btn btn-sm" disabled={saving}>
                  {saving ? "Saving..." : "Save Note"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
