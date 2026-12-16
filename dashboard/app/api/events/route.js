import { withDb } from "../../../lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Join mappings so identities assigned after an alert still show up
    const rows = withDb((db) => db.prepare(`
      SELECT a.id, a.person_id, a.timestamp, a.screenshot, a.clip, a.flagged, a.note,
             COALESCE(a.employee_id, m.employee_id) AS employee_id, e.employee_name AS name
      FROM activity_logs a
      LEFT JOIN tracking_mappings m
        ON m.session_id = a.session_id AND m.tracking_id = a.person_id
      LEFT JOIN employees e ON e.employee_id = COALESCE(a.employee_id, m.employee_id)
      WHERE a.activity = 'PHONE_USE'
      ORDER BY a.id DESC LIMIT 500`).all());
    return Response.json(rows);
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(req) {
  const { id, flagged, note } = await req.json();
  if (!Number.isInteger(id)) return Response.json({ error: "Bad id" }, { status: 400 });
  withDb((db) => db.prepare("UPDATE activity_logs SET flagged=?, note=? WHERE id=?")
    .run(flagged ? 1 : 0, String(note ?? "").slice(0, 300), id));
  return Response.json({ ok: true });
}
