import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Projects } from "./projects";

export const metadata: Metadata = {
  title: "项目管理",
  robots: { index: false, follow: false },
};

export default async function ProjectsPage() {
  const { blogName } = await getHomeInfo();
  return <Projects blogName={blogName} />;
}
