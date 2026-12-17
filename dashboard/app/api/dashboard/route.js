import { requireAuth } from "../../../lib/auth";
import {
  EMPLOYEE_JOIN_SQL,
  RESOLVED_EMPLOYEE_SQL,
  eventMediaInfo,
  localDateToUtcRange,
  sqliteUtcToIso,
  withDb,
} from "../../../lib/db";
import { validateDateParam, validateTzOffset } from "../../../lib/validation";

function mapEventRow(row) {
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

export async function GET(req) {
  const authError = await requireAuth();
  if (authError) return authError;

  const url = new URL(req.url);
  const dateParam = url.searchParams.get("date");
  const tzParam = url.searchParams.get("tzOffset");
  const employeeParam = (url.searchParams.get("employee") || "").trim();
  const flaggedOnly = url.searchParams.get("flagged") === "1" || url.searchParams.get("flagged") === "true";
  const historyEmployee = (url.searchParams.get("historyEmployee") || "").trim();

  const tzOffset = validateTzOffset(tzParam);
  if (tzOffset === null) {
    return Response.json({ error: "Invalid tzOffset parameter" }, { status: 400 });
  }

  const allDates = dateParam === "all";
  const selectedDate = allDates ? null : validateDateParam(dateParam);
  if (!allDates && !selectedDate) {
    return Response.json({ error: "Invalid date parameter (expected YYYY-MM-DD or all)" }, { status: 400 });
  }

  if (employeeParam && !/^[A-Za-z0-9_-]{1,32}$/.test(employeeParam)) {
    return Response.json({ error: "Invalid employee filter" }, { status: 400 });
  }
  if (historyEmployee && !/^[A-Za-z0-9_-]{1,32}$/.test(historyEmployee)) {
    return Response.json({ error: "Invalid historyEmployee filter" }, { status: 400 });
  }

  // Client local "today"
  const nowLocal = new Date(Date.now() - tzOffset * 60 * 1000);
  const todayStr = `${nowLocal.getUTCFullYear()}-${String(nowLocal.getUTCMonth() + 1).padStart(2, "0")}-${String(
    nowLocal.getUTCDate()
  ).padStart(2, "0")}`;
  const todayRange = localDateToUtcRange(todayStr, tzOffset);
  const selectedRange = selectedDate ? localDateToUtcRange(selectedDate, tzOffset) : null;

  const data = withDb((db) => {
    // 1. Today's overview (always today in local time)
    const todayCounts = db
      .prepare(
        `
        SELECT
          SUM(CASE WHEN activity = 'PHONE_USE' THEN 1 ELSE 0 END) AS phone_alerts,
          SUM(CASE WHEN activity = 'PHONE_USE' AND COALESCE(flagged, 0) = 1 THEN 1 ELSE 0 END) AS flagged_count,
          SUM(CASE WHEN activity = 'ENTRY' THEN 1 ELSE 0 END) AS entries,
          SUM(CASE WHEN activity = 'EXIT' THEN 1 ELSE 0 END) AS exits
        FROM activity_logs
        WHERE datetime(timestamp) >= ? AND datetime(timestamp) < ?
      `
      )
      .get(todayRange.startUtc, todayRange.endUtc);

    const todayEntries = Number(todayCounts?.entries || 0);
    const todayExits = Number(todayCounts?.exits || 0);

    const overview = {
      date: todayStr,
      phone_alerts: Number(todayCounts?.phone_alerts || 0),
      flagged_count: Number(todayCounts?.flagged_count || 0),
      entries: todayEntries,
      exits: todayExits,
      people_present: Math.max(0, todayEntries - todayExits),
    };

    // 2. Filtered PHONE_USE alerts (for list & timeline)
    const whereClauses = ["a.activity = 'PHONE_USE'"];
    const params = [];

    if (selectedRange) {
      whereClauses.push("datetime(a.timestamp) >= ? AND datetime(a.timestamp) < ?");
      params.push(selectedRange.startUtc, selectedRange.endUtc);
    }
    if (employeeParam) {
      whereClauses.push("COALESCE(tm.employee_id, a.employee_id, 'UNKNOWN') = ?");
      params.push(employeeParam);
    }
    if (flaggedOnly) {
      whereClauses.push("COALESCE(a.flagged, 0) = 1");
    }

    const alerts = db
      .prepare(
        `
        SELECT
          a.id, a.person_id, a.activity, a.timestamp, a.confidence,
          a.session_id, COALESCE(a.flagged, 0) AS flagged, a.review_note,
          ${RESOLVED_EMPLOYEE_SQL}
        FROM activity_logs a
        ${EMPLOYEE_JOIN_SQL}
        WHERE ${whereClauses.join(" AND ")}
        ORDER BY datetime(a.timestamp) DESC, a.id DESC
        LIMIT 500
      `
      )
      .all(...params)
      .map(mapEventRow);

    // 3. Per-employee phone alert ranking (respects selected date if not 'all')
    const rankClauses = ["a.activity = 'PHONE_USE'"];
    const rankParams = [];
    if (selectedRange) {
      rankClauses.push("datetime(a.timestamp) >= ? AND datetime(a.timestamp) < ?");
      rankParams.push(selectedRange.startUtc, selectedRange.endUtc);
    }

    const rankings = db
      .prepare(
        `
        SELECT
          ${RESOLVED_EMPLOYEE_SQL},
          COUNT(*) AS total_alerts,
          SUM(CASE WHEN COALESCE(a.flagged, 0) = 1 THEN 1 ELSE 0 END) AS flagged_alerts,
          MAX(a.timestamp) AS last_alert_at
        FROM activity_logs a
        ${EMPLOYEE_JOIN_SQL}
        WHERE ${rankClauses.join(" AND ")}
        GROUP BY resolved_employee_id, employee_name
        ORDER BY total_alerts DESC, flagged_alerts DESC, last_alert_at DESC
      `
      )
      .all(...rankParams)
      .map((r) => ({
        employee_id: r.resolved_employee_id,
        employee_name: r.employee_name,
        total_alerts: Number(r.total_alerts),
        flagged_alerts: Number(r.flagged_alerts || 0),
        last_alert_iso: sqliteUtcToIso(r.last_alert_at),
      }));

    // 4. Optional per-employee full history (alerts + entries/exits)
    let employee_history = [];
    if (historyEmployee) {
      employee_history = db
        .prepare(
          `
          SELECT
            a.id, a.person_id, a.activity, a.timestamp, a.confidence,
            a.session_id, COALESCE(a.flagged, 0) AS flagged, a.review_note,
            ${RESOLVED_EMPLOYEE_SQL}
          FROM activity_logs a
          ${EMPLOYEE_JOIN_SQL}
          WHERE COALESCE(tm.employee_id, a.employee_id, 'UNKNOWN') = ?
          ORDER BY datetime(a.timestamp) DESC, a.id DESC
          LIMIT 200
        `
        )
        .all(historyEmployee)
        .map(mapEventRow);
    }

    // 5. Entry / Exit records & summary (for selected date + employee filter)
    const moveClauses = ["a.activity IN ('ENTRY', 'EXIT')"];
    const moveParams = [];
    if (selectedRange) {
      moveClauses.push("datetime(a.timestamp) >= ? AND datetime(a.timestamp) < ?");
      moveParams.push(selectedRange.startUtc, selectedRange.endUtc);
    }
    if (employeeParam) {
      moveClauses.push("COALESCE(tm.employee_id, a.employee_id, 'UNKNOWN') = ?");
      moveParams.push(employeeParam);
    }

    const entry_exit_records = db
      .prepare(
        `
        SELECT
          a.id, a.person_id, a.activity, a.timestamp, a.confidence,
          a.session_id, COALESCE(a.flagged, 0) AS flagged, a.review_note,
          ${RESOLVED_EMPLOYEE_SQL}
        FROM activity_logs a
        ${EMPLOYEE_JOIN_SQL}
        WHERE ${moveClauses.join(" AND ")}
        ORDER BY datetime(a.timestamp) DESC, a.id DESC
        LIMIT 300
      `
      )
      .all(...moveParams)
      .map(mapEventRow);

    const summaryMap = new Map();
    for (const rec of entry_exit_records) {
      const key = rec.employee_id;
      if (!summaryMap.has(key)) {
        summaryMap.set(key, {
          employee_id: rec.employee_id,
          employee_name: rec.employee_name,
          entries: 0,
          exits: 0,
          latest_movement: rec.activity,
          last_recorded_iso: rec.timestamp_iso,
        });
      }
      const item = summaryMap.get(key);
      if (rec.activity === "ENTRY") item.entries += 1;
      if (rec.activity === "EXIT") item.exits += 1;
    }
    const entry_exit_summary = Array.from(summaryMap.values());

    // 6. Camera session, active tracks, session tracks, and employees
    const sessionRow = db.prepare("SELECT session_id FROM camera_sessions LIMIT 1").get();
    const sessionId = sessionRow?.session_id || null;

    let active_tracks = [];
    let session_tracks = [];
    if (sessionId) {
      active_tracks = db
        .prepare(
          `
          SELECT
            at.tracking_id,
            at.last_seen,
            CASE WHEN at.last_seen >= datetime('now', '-15 seconds') THEN 1 ELSE 0 END AS is_live,
            COALESCE(tm.employee_id, 'UNKNOWN') AS employee_id,
            CASE
              WHEN tm.employee_id = 'VISITOR' THEN 'Visitor'
              WHEN tm.employee_id = 'UNKNOWN' THEN 'Unknown'
              WHEN e.employee_name IS NOT NULL THEN e.employee_name
              WHEN tm.employee_id IS NOT NULL THEN tm.employee_id
              ELSE 'Unknown'
            END AS employee_name
          FROM active_tracks at
          LEFT JOIN tracking_mappings tm
            ON tm.session_id = at.session_id AND tm.tracking_id = at.tracking_id
          LEFT JOIN employees e
            ON e.employee_id = tm.employee_id
          WHERE at.session_id = ?
          ORDER BY is_live DESC, at.last_seen DESC, at.tracking_id ASC
        `
        )
        .all(sessionId)
        .map((t) => ({
          tracking_id: t.tracking_id,
          last_seen_iso: sqliteUtcToIso(t.last_seen),
          is_live: Boolean(t.is_live),
          employee_id: t.employee_id,
          employee_name: t.employee_name,
        }));

      session_tracks = active_tracks;
      active_tracks = active_tracks.filter((t) => t.is_live);
    }

    const employees = db
      .prepare("SELECT employee_id, employee_name, badge_code FROM employees ORDER BY employee_name ASC")
      .all();

    return {
      date: allDates ? "all" : selectedDate,
      today: todayStr,
      overview,
      alerts,
      rankings,
      employee_history,
      entry_exit_summary,
      entry_exit_records,
      session: {
        session_id: sessionId,
        active_tracks,
        session_tracks,
      },
      employees,
    };
  });

  return Response.json(data);
}
