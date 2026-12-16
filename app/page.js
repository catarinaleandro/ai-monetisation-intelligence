import { cookies } from "next/headers";
import Welcome from "./welcome";
import DashboardPage from "./dashboard-page";
import { sections } from "./dashboard-navigation";

export default async function Home({ searchParams }) {
  if (!(await cookies()).has("dashboard_welcomed") && (await searchParams)?.skip !== "1") return <Welcome />;
  return <DashboardPage section={sections[0]} searchParams={searchParams} />;
}
