import { setTimeout as delay } from "node:timers/promises";
import type { ServerConfig } from "../config.mjs";

type SearchConfig = NonNullable<ServerConfig["search"]>;
type SearchTask = { taskUid: number };
type SearchSettings = { searchableAttributes: string[]; displayedAttributes: string[] };
type SearchHits = { hits: { id: string }[]; estimatedTotalHits: number };

const settings: SearchSettings = {
  searchableAttributes: ["titleZh", "titleEn", "tags", "bodyZh", "bodyEn"],
  displayedAttributes: ["id"],
};

export class MeilisearchClient {
  private readonly indexPath: string;

  constructor(private readonly config: SearchConfig) {
    this.indexPath = "/indexes/" + config.index;
  }

  private async request<T>(path: string, method = "GET", body?: object, allowMissingIndex = false): Promise<T> {
    const headers = new Headers({ Accept: "application/json" });
    if (body) headers.set("Content-Type", "application/json");
    if (this.config.apiKey) headers.set("Authorization", "Bearer " + this.config.apiKey);
    const response = await fetch(this.config.origin + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
      redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (allowMissingIndex && response.status === 404) {
      const error = await response.json() as { code?: string };
      if (error.code === "index_not_found") return null as T;
    }
    if (!response.ok) throw new Error(`Meilisearch returned HTTP ${response.status}.`);
    return await response.json() as T;
  }

  async ensureIndex() {
    const current = await this.request<SearchSettings | null>(this.indexPath + "/settings", "GET", undefined, true);
    if (!current) {
      await this.waitForTask(await this.request<SearchTask>("/indexes", "POST", { uid: this.config.index, primaryKey: "id" }));
    }
    if (!current || JSON.stringify(current.searchableAttributes) !== JSON.stringify(settings.searchableAttributes) ||
        JSON.stringify(current.displayedAttributes) !== JSON.stringify(settings.displayedAttributes)) {
      await this.waitForTask(await this.request<SearchTask>(this.indexPath + "/settings", "PATCH", settings));
    }
  }

  private async waitForTask({ taskUid }: SearchTask) {
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const task = await this.request<{ status: string }>("/tasks/" + taskUid);
      if (task.status === "succeeded") return;
      if (task.status === "failed" || task.status === "canceled") throw new Error("Meilisearch indexing task failed.");
      await delay(150);
    }
    throw new Error("Meilisearch indexing task timed out.");
  }

  async replaceDocuments(documents: object[]) {
    const task = await this.request<SearchTask>(this.indexPath + "/documents?primaryKey=id", "POST", documents);
    await this.waitForTask(task);
  }

  async deleteDocuments(ids: string[]) {
    const task = await this.request<SearchTask>(this.indexPath + "/documents/delete-batch", "POST", ids);
    await this.waitForTask(task);
  }

  search(q: string, limit: number, offset: number) {
    return this.request<SearchHits>(this.indexPath + "/search", "POST", {
      q, limit, offset, attributesToRetrieve: ["id"], matchingStrategy: "all",
    });
  }
}
