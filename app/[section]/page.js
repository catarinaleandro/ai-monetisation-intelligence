import { notFound } from "next/navigation";
import DashboardPage from "../dashboard-page";
import { sections } from "../dashboard-navigation";

export async function generateMetadata({ params }) {
  const { section } = await params;
  const page = sections.find(item => item.id === section && item.href !== "/");
  return page ? { title: page.title } : {};
}

export default async function SectionPage({ params, searchParams }) {
  const { section } = await params;
  const page = sections.find(item => item.id === section && item.href !== "/");
  if (!page) notFound();
  return <DashboardPage section={page} searchParams={searchParams} />;
}
