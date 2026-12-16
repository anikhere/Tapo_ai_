import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ROOT } from "./env";

export { ROOT };

export const DB_PATH = path.join(ROOT, "office.db");
export const MEDIA_DIR = path.join(ROOT, "media");

let schemaReady = false;

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      activity TEXT NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      confidence REAL,
      employee_id TEXT,
      session_id TEXT,
      flagged INTEGER NOT NULL DEFAULT 0,
      review_note TEXT
    );
    CREATE TABLE IF NOT EXISTS employees (
      employee_id TEXT PRIMARY KEY,
      employee_name TEXT NOT NULL,
      badge_code TEXT UNIQUE
    );
    CREATE TABLE IF NOT EXISTS tracking_mappings (
      session_id TEXT NOT NULL,
      tracking_id INTEGER NOT NULL,
      employee_id TEXT NOT NULL,
      PRIMARY KEY (session_id, tracking_id)
    );
    CREATE TABLE IF NOT EXISTS active_tracks (
      session_id TEXT,
      tracking_id INTEGER,
      last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (session_id, tracking_id)
    );
    CREATE TABLE IF NOT EXISTS camera_sessions (
      id INTEGER PRIMARY KEY,
      session_id TEXT
    );
  `);

  const cols = db.prepare("PRAGMA table_info(activity_logs)").all().map((c) => c.name);
  if (!cols.includes("employee_id")) {
    db.exec("ALTER TABLE activity_logs ADD COLUMN employee_id TEXT");
  }
  if (!cols.includes("session_id")) {
    db.exec("ALTER TABLE activity_logs ADD COLUMN session_id TEXT");
  }
  if (!cols.includes("flagged")) {
    db.exec("ALTER TABLE activity_logs ADD COLUMN flagged INTEGER NOT NULL DEFAULT 0");
  }
  if (!cols.includes("review_note")) {
    db.exec("ALTER TABLE activity_logs ADD COLUMN review_note TEXT");
  }
}

export function withDb(fn) {
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA busy_timeout = 5000;");
  if (!schemaReady || !fs.existsSync(DB_PATH)) {
    ensureSchema(db);
    schemaReady = true;
  } else {
    // Always verify new columns safely if Python recreated office.db
    ensureSchema(db);
  }
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

export function sqliteUtcToIso(ts) {
  if (!ts) return null;
  if (typeof ts === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(ts)) {
    return ts.slice(0, 19).replace(" ", "T") + "Z";
  }
  return ts;
}

export function formatSqliteUtc(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

export function localDateToUtcRange(dateStr, tzOffsetMinutes) {
  const [y, m, d] = dateStr.split("-").map(Number);
  // getTimezoneOffset() = UTC - local in minutes
  const startUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) + tzOffsetMinutes * 60 * 1000;
  const endUtcMs = startUtcMs + 24 * 60 * 60 * 1000;
  return {
    startUtc: formatSqliteUtc(new Date(startUtcMs)),
    endUtc: formatSqliteUtc(new Date(endUtcMs)),
  };
}

export function eventMediaInfo(eventId) {
  const jpgName = `event_${eventId}.jpg`;
  const mp4Name = `event_${eventId}.mp4`;
  return {
    has_screenshot: fs.existsSync(path.join(MEDIA_DIR, jpgName)),
    has_video: fs.existsSync(path.join(MEDIA_DIR, mp4Name)),
    screenshot_url: `/api/media/${jpgName}`,
    video_url: `/api/media/${mp4Name}`,
  };
}

export const RESOLVED_EMPLOYEE_SQL = `
  COALESCE(tm.employee_id, a.employee_id, 'UNKNOWN') AS resolved_employee_id,
  CASE
    WHEN COALESCE(tm.employee_id, a.employee_id) = 'VISITOR' THEN 'Visitor'
    WHEN COALESCE(tm.employee_id, a.employee_id) = 'UNKNOWN' THEN 'Unknown'
    WHEN e.employee_name IS NOT NULL THEN e.employee_name
    WHEN COALESCE(tm.employee_id, a.employee_id) IS NOT NULL THEN COALESCE(tm.employee_id, a.employee_id)
    ELSE 'Unknown'
  END AS employee_name
`;

export const EMPLOYEE_JOIN_SQL = `
  LEFT JOIN tracking_mappings tm
    ON tm.session_id = a.session_id AND tm.tracking_id = a.person_id
  LEFT JOIN employees e
    ON e.employee_id = COALESCE(tm.employee_id, a.employee_id)
`;
