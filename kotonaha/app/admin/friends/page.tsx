import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Friends } from "./friends";

export const metadata: Metadata = {
  title: "友链管理",
  robots: { index: false, follow: false },
};

export default async function FriendsPage() {
  const { blogName } = await getHomeInfo();
  return <Friends blogName={blogName} />;
}
