import { cookies } from "next/headers";
import {
  createSessionToken,
  isAuthConfigured,
  sessionCookieOptions,
  verifyPassword,
} from "../../../../lib/auth";

export async function POST(req) {
  if (!isAuthConfigured()) {
    return Response.json(
      { error: "DASHBOARD_PASSWORD is not configured in .env" },
      { status: 503 }
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const password = body?.password;
  if (typeof password !== "string" || password.length === 0 || password.length > 256) {
    return Response.json({ error: "Password is required" }, { status: 400 });
  }

  if (!verifyPassword(password)) {
    return Response.json({ error: "Invalid password" }, { status: 401 });
  }

  const token = createSessionToken();
  const cookieStore = await cookies();
  cookieStore.set({
    ...sessionCookieOptions(),
    value: token,
  });

  return Response.json({ ok: true });
}
