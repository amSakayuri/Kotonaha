import type { NumberedPage, Project } from "@/lib/api/public";
import { AdminError, getJson, write } from "../api";

export type RecordData = Omit<Project, "name"> & {
  descriptionEn: string | null;
};
export type Fields = Omit<RecordData, "id" | "projectUrl">;

export async function readProjects(signal: AbortSignal) {
  const items: RecordData[] = [];
  // 中文查询保留原始中文简介，同时返回 descriptionEn，避免英文回退覆盖中文。
  for (let page = 1; ; page++) {
    const data = await getJson<NumberedPage<RecordData>>(
      `/api/v1/projects?lang=zh&page=${page}&limit=100`,
      { signal },
    );
    items.push(...data.items);
    if (page * data.limit >= data.total) return items;
  }
}

export function saveDetails(fields: Fields, id?: string) {
  return id
    ? write<RecordData>("projects/" + encodeURIComponent(id), "PUT", fields)
    : write<RecordData>("projects", "POST", fields);
}

export function saveLink(id: string, projectUrl: string | null) {
  return write<RecordData>(
    "projects/" + encodeURIComponent(id) + "/link",
    "PUT",
    { projectUrl },
  );
}

export async function deleteProject(id: string) {
  // 删除成功时返回 204，没有 JSON 响应体。
  const response = await fetch(
    "/api/v1/admin/projects/" + encodeURIComponent(id),
    {
      method: "DELETE",
      signal: AbortSignal.timeout(20000),
    },
  );
  if (response.status !== 204) throw new AdminError(response.status);
}

export function errorMessage(error: unknown) {
  if (error instanceof AdminError) {
    switch (error.status) {
      case 400:
        return "请检查项目内容和地址格式。";
      case 401:
        return "登录已过期，请重新登录。";
      case 403:
        return "当前账号或请求来源无权操作。";
      case 404:
        return "项目不存在，请刷新列表。";
    }
  }
  return "请求未完成，请检查网络并刷新列表核对结果。";
}

export function validUrl(value: string, allowHttp = false) {
  if (/[\\\s]/u.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  if (
    !value.startsWith("https://") &&
    !(allowHttp && value.startsWith("http://"))
  )
    return false;
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}
