import { requireAuth } from "../../../lib/auth";
import { withDb } from "../../../lib/db";
import { validateEmployeeCreate } from "../../../lib/validation";

export async function GET() {
  const authError = await requireAuth();
  if (authError) return authError;

  const employees = withDb((db) =>
    db
      .prepare("SELECT employee_id, employee_name, badge_code FROM employees ORDER BY employee_name ASC")
      .all()
  );
  return Response.json({ employees });
}

export async function POST(req) {
  const authError = await requireAuth();
  if (authError) return authError;

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = validateEmployeeCreate(body);
  if (parsed.error) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const { employee_id, employee_name, badge_code } = parsed.data;

  try {
    const created = withDb((db) => {
      db.prepare(
        "INSERT INTO employees (employee_id, employee_name, badge_code) VALUES (?, ?, ?)"
      ).run(employee_id, employee_name, badge_code);
      return db
        .prepare("SELECT employee_id, employee_name, badge_code FROM employees WHERE employee_id = ?")
        .get(employee_id);
    });
    return Response.json({ employee: created }, { status: 201 });
  } catch (err) {
    const msg = String(err?.message || "");
    if (msg.includes("UNIQUE")) {
      return Response.json(
        { error: "Employee ID or badge code already exists" },
        { status: 409 }
      );
    }
    return Response.json({ error: "Failed to create employee" }, { status: 500 });
  }
}
