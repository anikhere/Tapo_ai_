"use client";

function getLocalMinutes(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 0;
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
}

function formatLocalTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function DayTimeline({ date, alerts, onSelectAlert, onJumpToday }) {
  if (date === "all") {
    return (
      <section className="panel" aria-labelledby="timeline-heading">
        <div className="panel-header">
          <div>
            <h2 id="timeline-heading" className="panel-title">Day Alert Timeline</h2>
            <div className="panel-sub">Select a specific date to inspect the 24-hour alert timeline.</div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onJumpToday}>
            Jump to Today
          </button>
        </div>
        <div className="empty-box">Showing all dates in the alert feed below.</div>
      </section>
    );
  }

  return (
    <section className="panel" aria-labelledby="timeline-heading">
      <div className="panel-header">
        <div>
          <h2 id="timeline-heading" className="panel-title">
            Day Alert Timeline <span className="mono" style={{ color: "var(--text-secondary)", fontWeight: 500 }}>({date})</span>
          </h2>
          <div className="panel-sub">
            Local time (00:00 – 24:00). Click any marker to open its video clip and screenshot.
          </div>
        </div>
        <div className="legend-row">
          <span className="legend-item">
            <span className="dot-amber" aria-hidden="true" /> Phone Alert ({alerts.filter((a) => !a.flagged).length})
          </span>
          <span className="legend-item">
            <span className="dot-red" aria-hidden="true" /> Flagged ({alerts.filter((a) => a.flagged).length})
          </span>
        </div>
      </div>

      {alerts.length === 0 ? (
        <div className="empty-box">No phone-use alerts recorded for {date} under current filters.</div>
      ) : (
        <div className="timeline-wrap">
          <div className="timeline-track" role="region" aria-label="24-hour alert markers">
            <div className="timeline-axis-line" aria-hidden="true" />
            {alerts.map((alert, idx) => {
              const pct = Math.min(98.2, Math.max(1.8, (getLocalMinutes(alert.timestamp_iso) / 1440) * 100));
              const timeStr = formatLocalTime(alert.timestamp_iso);
              // Slight stagger vertically when markers are dense
              const laneOffset = ((idx % 3) - 1) * 9;
              return (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => onSelectAlert(alert)}
                  className={`timeline-marker ${alert.flagged ? "flagged" : ""}`}
                  style={{
                    left: `${pct}%`,
                    top: `calc(50% + ${laneOffset}px)`,
                    animationDelay: `${Math.min(idx * 25, 350)}ms`,
                  }}
                  title={`#${alert.id} · ${timeStr} · ${alert.employee_name}${alert.flagged ? " (Flagged)" : ""}`}
                  aria-label={`Open evidence for alert ${alert.id} at ${timeStr}, ${alert.employee_name}${alert.flagged ? ", flagged" : ""}`}
                />
              );
            })}
          </div>
          <div className="timeline-ticks" aria-hidden="true">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>
        </div>
      )}
    </section>
  );
}
