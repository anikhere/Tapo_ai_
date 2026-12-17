import { cookies } from "next/headers";
import { sessionCookieOptions } from "../../../../lib/auth";

export async function POST() {
  const cookieStore = await cookies();
  cookieStore.set({
    ...sessionCookieOptions(0),
    value: "",
  });
  return Response.json({ ok: true });
}
