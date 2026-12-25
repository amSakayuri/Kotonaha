export class AdminError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

export async function getJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const timeout = AbortSignal.timeout(20000);
  const response = await fetch(path, {
    cache: "no-store",
    ...options,
    signal: options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout,
  });
  if (!response.ok) throw new AdminError(response.status);
  return response.json();
}

export function request<T>(path: string, options?: RequestInit) {
  return getJson<T>("/api/v1/admin/" + path, options);
}

export function write<T>(path: string, method: "POST" | "PUT", body?: unknown) {
  return request<T>(path, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
}
