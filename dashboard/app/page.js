"use client";
import { useEffect, useState } from "react";

const when = (t) => new Date(t.replace(" ", "T") + "Z"); // SQLite stores UTC
const who = (e) => e.name || (e.employee_id === "VISITOR" ? "Visitor" : `Unidentified #${e.person_id}`);
const clock = (e) => when(e.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayOf = (e) => when(e.timestamp).toLocaleDateString("en-CA");

export default function Page() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState("");
  const [day, setDay] = useState("");
  const [person, setPerson] = useState("");
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [openId, setOpenId] = useState(null);

  async function load() {
    try {
      const res = await fetch("/api/events");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setEvents(data); setError("");
    } catch (err) { setError(err.message); }
  }
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);

  const all = events || [];
  const days = [...new Set(all.map(dayOf))];
  const activeDay = day || days[0] || "";
  const today = all.filter((e) => dayOf(e) === activeDay);
  const counts = Object.entries(today.reduce((m, e) => ({ ...m, [who(e)]: (m[who(e)] || 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1]);
  const list = today.filter((e) => (!person || who(e) === person) && (!onlyFlagged || e.flagged));
  const open = all.find((e) => e.id === openId);

  return (
    <main>
      <header>
        <div>
          <h1>Phone use review</h1>
          <p>{today.length} alerts, {today.filter((e) => e.flagged).length} flagged</p>
        </div>
        <div className="controls">
          <select aria-label="Day" value={activeDay} onChange={(e) => { setDay(e.target.value); setPerson(""); }}>
            {days.map((d) => <option key={d}>{d}</option>)}
          </select>
          <button aria-pressed={onlyFlagged} onClick={() => setOnlyFlagged(!onlyFlagged)}>Flagged only</button>
        </div>
      </header>

      {error && <p className="error">Could not read the database: {error}</p>}

      <section className="timeline" aria-label="Alerts across the day">
        <div className="track">
          {list.map((e) => {
            const d = when(e.timestamp);
            const left = ((d.getHours() * 60 + d.getMinutes()) / 1440) * 100;
            return <button key={e.id} className={e.flagged ? "tick red" : "tick"} style={{ left: `${left}%` }}
              title={`${who(e)}, ${clock(e)}`} aria-label={`${who(e)}, ${clock(e)}`} onClick={() => setOpenId(e.id)} />;
          })}
        </div>
        <div className="hours">{["00:00", "06:00", "12:00", "18:00", "24:00"].map((h) => <span key={h}>{h}</span>)}</div>
      </section>

      <div className="layout">
        <aside>
          <h2>By person</h2>
          {counts.map(([name, n]) => (
            <button key={name} className="person" aria-pressed={person === name}
              onClick={() => setPerson(person === name ? "" : name)}>
              <span>{name}</span><b>{n}</b>
              <i style={{ width: `${(n / counts[0][1]) * 100}%` }} />
            </button>
          ))}
        </aside>

        <section className="grid">
          {list.map((e) => (
            <button key={e.id} className={e.flagged ? "card flagged" : "card"} onClick={() => setOpenId(e.id)}>
              {e.screenshot ? <img src={`/api/media/${e.screenshot}`} alt="" loading="lazy" /> : <div className="none">No screenshot</div>}
              <strong>{who(e)}</strong>
              <span>{clock(e)}{e.flagged ? ", flagged" : ""}</span>
            </button>
          ))}
          {events && !list.length && <p>No phone alerts match. Start the camera pipeline or clear the filters.</p>}
          {!events && !error && <p>Loading alerts…</p>}
        </section>
      </div>

      {open && <Viewer key={open.id} e={open} close={() => setOpenId(null)} reload={load} />}
    </main>
  );
}

function Viewer({ e, close, reload }) {
  const [tab, setTab] = useState(e.clip ? "video" : "shot");
  const [note, setNote] = useState(e.note || "");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const onKey = (k) => k.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  async function save(flagged) {
    const res = await fetch("/api/events", { method: "PATCH", body: JSON.stringify({ id: e.id, flagged, note }) });
    setStatus(res.ok ? "Saved" : "Could not save. Try again.");
    reload();
  }

  return (
    <div className="backdrop" onClick={close}>
      <div className="viewer" role="dialog" aria-modal="true" onClick={(x) => x.stopPropagation()}>
        <div className="bar">
          <div><h2>{who(e)}</h2><span>{when(e.timestamp).toLocaleString()}</span></div>
          <button onClick={close}>Close</button>
        </div>
        <div className="bar tabs">
          <button aria-pressed={tab === "video"} onClick={() => setTab("video")}>Video</button>
          <button aria-pressed={tab === "shot"} onClick={() => setTab("shot")}>Screenshot</button>
        </div>
        <div className="screen">
          {tab === "video"
            ? e.clip ? <video src={`/api/media/${e.clip}`} controls autoPlay muted playsInline /> : <p>Clip is still recording or was not saved.</p>
            : e.screenshot ? <img src={`/api/media/${e.screenshot}`} alt={`Screenshot of ${who(e)}`} /> : <p>No screenshot saved.</p>}
        </div>
        <textarea aria-label="Review note" placeholder="Add a review note" value={note} maxLength={300}
          onChange={(x) => setNote(x.target.value)} />
        <div className="bar">
          <button className="flag" onClick={() => save(!e.flagged)}>{e.flagged ? "Remove flag" : "Flag moment"}</button>
          <span role="status">{status}</span>
          <button onClick={() => save(e.flagged)}>Save note</button>
        </div>
      </div>
    </div>
  );
}
