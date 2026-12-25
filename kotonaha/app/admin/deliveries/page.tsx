import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Deliveries } from "./deliveries";

export const metadata: Metadata = {
  title: "邮件投递",
  robots: { index: false, follow: false },
};
export default async function DeliveriesPage() {
  const { blogName } = await getHomeInfo();
  return <Deliveries blogName={blogName} />;
}
