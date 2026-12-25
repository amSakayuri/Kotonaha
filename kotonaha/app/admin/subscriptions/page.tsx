import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Subscriptions } from "./subscriptions";

export const metadata: Metadata = {
  title: "订阅管理",
  robots: { index: false, follow: false },
};

export default async function SubscriptionsPage() {
  const { blogName } = await getHomeInfo();
  return <Subscriptions blogName={blogName} />;
}
