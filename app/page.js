import DashboardPage from "./dashboard-page";
import { sections } from "./dashboard-navigation";

export default function Home({ searchParams }) {
  return <DashboardPage section={sections[0]} searchParams={searchParams} />;
}
