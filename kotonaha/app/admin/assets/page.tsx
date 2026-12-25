import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Assets } from "./assets";

export const metadata: Metadata = {
  title: "资源管理",
  robots: { index: false, follow: false },
};

export default async function AssetsPage() {
  const { blogName } = await getHomeInfo();
  return <Assets blogName={blogName} />;
}
