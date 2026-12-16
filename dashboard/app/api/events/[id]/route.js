import { requireAuth } from "../../../../lib/auth";
import {
  EMPLOYEE_JOIN_SQL,
  RESOLVED_EMPLOYEE_SQL,
  eventMediaInfo,
  sqliteUtcToIso,
  withDb,
} from "../../../../lib/db";
import { parseEventId, validateEventPatch } from "../../../../lib/validation";

function getEnrichedEvent(db, eventId) {
  const row = db
    .prepare(
      `
      SELECT
        a.id, a.person_id, a.activity, a.timestamp, a.confidence,
        a.session_id, COALESCE(a.flagged, 0) AS flagged, a.review_note,
        ${RESOLVED_EMPLOYEE_SQL}
      FROM activity_logs a
      ${EMPLOYEE_JOIN_SQL}
      WHERE a.id = ?
    `
    )
    .get(eventId);
  if (!row) return null;
  return {
    id: row.id,
    person_id: row.person_id,
    activity: row.activity,
    timestamp: row.timestamp,
    timestamp_iso: sqliteUtcToIso(row.timestamp),
    confidence: row.confidence,
    employee_id: row.resolved_employee_id,
    employee_name: row.employee_name,
    session_id: row.session_id,
    flagged: Boolean(row.flagged),
    review_note: row.review_note ?? "",
    ...eventMediaInfo(row.id),
  };
}

export async function GET(_req, { params }) {
  const authError = await requireAuth();
  if (authError) return authError;

  const { id } = await params;
  const eventId = parseEventId(id);
  if (!eventId) {
    return Response.json({ error: "Invalid event ID" }, { status: 400 });
  }

  const event = withDb((db) => getEnrichedEvent(db, eventId));
  if (!event) {
    return Response.json({ error: "Event not found" }, { status: 404 });
  }
  return Response.json({ event });
}

export async function PATCH(req, { params }) {
  const authError = await requireAuth();
  if (authError) return authError;

  const { id } = await params;
  const eventId = parseEventId(id);
  if (!eventId) {
    return Response.json({ error: "Invalid event ID" }, { status: 400 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = validateEventPatch(body);
  if (parsed.error) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const result = withDb((db) => {
    const existing = db.prepare("SELECT id FROM activity_logs WHERE id = ?").get(eventId);
    if (!existing) return null;

    const sets = [];
    const values = [];
    if ("flagged" in parsed.data) {
      sets.push("flagged = ?");
      values.push(parsed.data.flagged);
    }
    if ("review_note" in parsed.data) {
      sets.push("review_note = ?");
      values.push(parsed.data.review_note);
    }
    values.push(eventId);

    db.prepare(`UPDATE activity_logs SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return getEnrichedEvent(db, eventId);
  });

  if (!result) {
    return Response.json({ error: "Event not found" }, { status: 404 });
  }
  return Response.json({ event: result });
}
