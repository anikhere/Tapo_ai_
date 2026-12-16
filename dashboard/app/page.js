import { redirect } from "next/navigation";
import { isAuthenticatedServer } from "../lib/auth";
import DashboardClient from "./components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authed = await isAuthenticatedServer();
  if (!authed) {
    redirect("/login");
  }
  return <DashboardClient />;
}
