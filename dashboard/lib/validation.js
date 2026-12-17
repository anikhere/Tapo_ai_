export function validateDateParam(value) {
  if (!value) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return value;
}

export function validateTzOffset(value) {
  if (value === null || value === undefined || value === "") {
    return new Date().getTimezoneOffset();
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < -840 || num > 840) {
    return null;
  }
  return num;
}

export function parseEventId(value) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
}

export function validateEventPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request body" };
  }
  const update = {};
  if ("flagged" in body) {
    if (typeof body.flagged !== "boolean" && body.flagged !== 0 && body.flagged !== 1) {
      return { error: "flagged must be a boolean" };
    }
    update.flagged = body.flagged ? 1 : 0;
  }
  if ("review_note" in body) {
    if (body.review_note !== null && typeof body.review_note !== "string") {
      return { error: "review_note must be a string" };
    }
    const trimmed = (body.review_note ?? "").trim();
    if (trimmed.length > 1000) {
      return { error: "review_note exceeds 1000 characters" };
    }
    update.review_note = trimmed;
  }
  if (Object.keys(update).length === 0) {
    return { error: "No valid fields to update" };
  }
  return { data: update };
}

export function validateEmployeeCreate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request body" };
  }
  const employeeId = typeof body.employee_id === "string" ? body.employee_id.trim() : "";
  const employeeName = typeof body.employee_name === "string" ? body.employee_name.trim() : "";
  const badgeCodeRaw = typeof body.badge_code === "string" ? body.badge_code.trim() : "";

  if (!/^[A-Za-z0-9_-]{2,32}$/.test(employeeId)) {
    return { error: "employee_id must be 2-32 chars (letters, numbers, _ or -)" };
  }
  if (employeeId.toUpperCase() === "VISITOR" || employeeId.toUpperCase() === "UNKNOWN") {
    return { error: "employee_id cannot be reserved name VISITOR or UNKNOWN" };
  }
  if (employeeName.length < 1 || employeeName.length > 80) {
    return { error: "employee_name must be 1-80 characters" };
  }
  if (badgeCodeRaw && !/^[A-Za-z0-9_-]{1,32}$/.test(badgeCodeRaw)) {
    return { error: "badge_code must be 1-32 chars (letters, numbers, _ or -)" };
  }
  return {
    data: {
      employee_id: employeeId,
      employee_name: employeeName,
      badge_code: badgeCodeRaw || null,
    },
  };
}

export function validateMappingBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request body" };
  }
  const sessionId = typeof body.session_id === "string" ? body.session_id.trim() : "";
  const employeeId = typeof body.employee_id === "string" ? body.employee_id.trim() : "";
  const trackingId = Number(body.tracking_id);

  if (!/^[A-Za-z0-9_-]{4,64}$/.test(sessionId)) {
    return { error: "Invalid session_id" };
  }
  if (!Number.isInteger(trackingId) || trackingId < 0) {
    return { error: "tracking_id must be a non-negative integer" };
  }
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(employeeId)) {
    return { error: "Invalid employee_id" };
  }
  return {
    data: {
      session_id: sessionId,
      tracking_id: trackingId,
      employee_id: employeeId,
    },
  };
}
