import { isAuthConfigured, isAuthenticatedServer } from "../../../../lib/auth";

export async function GET() {
  const authenticated = await isAuthenticatedServer();
  return Response.json({
    authenticated,
    configured: isAuthConfigured(),
  });
}
