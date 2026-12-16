import { requireAuth } from "../../../lib/auth";
import { withDb } from "../../../lib/db";
import { validateMappingBody } from "../../../lib/validation";

export async function POST(req) {
  const authError = await requireAuth();
  if (authError) return authError;

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = validateMappingBody(body);
  if (parsed.error) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const { session_id, tracking_id, employee_id } = parsed.data;

  const outcome = withDb((db) => {
    if (employee_id !== "VISITOR" && employee_id !== "UNKNOWN") {
      const emp = db
        .prepare("SELECT employee_id FROM employees WHERE employee_id = ?")
        .get(employee_id);
      if (!emp) {
        return { error: "Selected employee does not exist", status: 404 };
      }
    }

    db.prepare(
      `
      INSERT INTO tracking_mappings (session_id, tracking_id, employee_id)
      VALUES (?, ?, ?)
      ON CONFLICT(session_id, tracking_id)
      DO UPDATE SET employee_id = excluded.employee_id
    `
    ).run(session_id, tracking_id, employee_id);

    // Sync historical logs for this session + track so Streamlit dash.py also sees it
    db.prepare(
      `
      UPDATE activity_logs
      SET employee_id = ?
      WHERE session_id = ? AND person_id = ?
    `
    ).run(employee_id, session_id, tracking_id);

    return { ok: true };
  });

  if (outcome.error) {
    return Response.json({ error: outcome.error }, { status: outcome.status });
  }
  return Response.json({ ok: true, session_id, tracking_id, employee_id });
}
