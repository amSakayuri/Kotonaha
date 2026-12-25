import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Dashboard } from "./dashboard";

export const metadata: Metadata = {
  title: "访客概览",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const { blogName } = await getHomeInfo();
  return <Dashboard blogName={blogName} />;
}
