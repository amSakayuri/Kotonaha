import type { NumberedPage } from "@/lib/api/public";
import { AdminError, request } from "../api";
import { validUrl } from "../projects/api";

export type Asset = {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  size: number;
  createdAt: string;
  usageCount: number;
};
export type Reference = { name: string; url: string; sources: string[] };
export type Picture = Asset | Reference;
export const formats = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
];
export const limit = 12;

export function uploadIssue(file: File) {
  if (!formats.includes(file.type)) return "格式不支持";
  if (!file.size) return "文件为空";
  if (file.size > 10 * 1024 * 1024) return "单张图片不能超过 10 MB";
  const name = file.name.trim();
  if (!name || name.length > 255 || /[\p{Cc}\\/]/u.test(name))
    return "请使用不超过 255 个字符的有效文件名";
}

export function listAssets(page: number, query: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (query) params.set("q", query);
  return request<NumberedPage<Asset>>("assets?" + params, { signal });
}

export async function upload(file: File) {
  const body = new FormData();
  body.set("file", file);
  const asset = await request<Asset>("assets", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(120000),
  });
  if (!asset.id || !validUrl(asset.url))
    throw new Error("Invalid upload response");
  return asset;
}

export async function removeAsset(id: string) {
  const res = await fetch("/api/v1/admin/assets/" + encodeURIComponent(id), {
    method: "DELETE",
    signal: AbortSignal.timeout(20000),
  });
  if (res.status !== 204) throw new AdminError(res.status);
}

export function markdownImage({ name, url }: Picture) {
  const alt = name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[\\[\]]/g, "\\$&");
  return (
    "![" +
    alt +
    "](" +
    url.replace(/[()<>]/g, (c) => "%" + c.charCodeAt(0).toString(16)) +
    ")"
  );
}

export function errorText(error: unknown) {
  if (error instanceof AdminError) {
    switch (error.status) {
      case 401:
        return "登录已过期，请重新登录。";
      case 403:
        return "当前账号或请求来源无权操作。";
      case 404:
        return "找不到资源，请刷新后重试。";
      case 409:
        return "图片仍被引用，请先移除引用。";
      case 413:
        return "图片超过服务器的大小限制。";
      case 415:
      case 400:
        return "请检查文件格式和内容。";
    }
  }
  return "请求失败，请检查网络后重试。";
}
