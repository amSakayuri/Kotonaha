export function isPublicWebUrl(value: string, protocols: readonly ("https:" | "http:")[] = ["https:"]) {
  if (/[\\\s]/u.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  if (!protocols.some((protocol) => value.startsWith(protocol + "//")) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}
