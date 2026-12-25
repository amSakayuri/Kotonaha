import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Settings } from "./settings";

export const metadata: Metadata = {
  title: "站点设置",
  robots: { index: false, follow: false },
};

export default async function SettingsPage() {
  const { blogName } = await getHomeInfo();
  return <Settings blogName={blogName} />;
}
