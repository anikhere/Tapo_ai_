import { DatabaseSync } from "node:sqlite";
import path from "node:path";

export const ROOT = process.env.CCTV_ROOT || path.resolve(process.cwd(), "..");

export function withDb(fn) {
  const db = new DatabaseSync(path.join(ROOT, "office.db"));
  db.exec("PRAGMA busy_timeout = 3000");
  try { return fn(db); } finally { db.close(); }
}
