import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Posts } from "./posts";

export const metadata: Metadata = {
  title: "文章管理",
  robots: { index: false, follow: false },
};

export default async function PostsPage() {
  const { blogName } = await getHomeInfo();
  return <Posts blogName={blogName} />;
}
