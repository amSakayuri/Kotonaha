import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Account } from "./account";

export const metadata: Metadata = {
  title: "账户设置",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const { blogName } = await getHomeInfo();
  return <Account blogName={blogName} />;
}
