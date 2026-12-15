import { createHash } from "node:crypto";
import { RAW_ENTRY_WRITE_SCOPE, MEMORY_READ_SCOPE } from "./apiKeys";

export const personalScopes = [RAW_ENTRY_WRITE_SCOPE, MEMORY_READ_SCOPE];
export const issuer = () =>
  new URL(process.env.WASP_SERVER_URL || "https://api.memoato.com").origin;
export const appOrigin = () =>
  new URL(process.env.WASP_WEB_CLIENT_URL || "https://app.memoato.com").origin;
export const mcpResource = () => issuer() + "/mcp";

export function allowedCallback(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 512 || /[\s\\#?]/.test(value))
    return false;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.href !== value) return false;
    if (
      url.protocol === "http:" &&
      url.port &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    )
      return true;
    const configured = (process.env.MEMOATO_MCP_REDIRECT_URIS || "")
      .split(",")
      .map((uri) => uri.trim());
    return url.protocol === "https:" && configured.includes(value);
  } catch {
    return false;
  }
}

export function validPkce(verifier: unknown, challenge: string) {
  return (
    typeof verifier === "string" &&
    /^[A-Za-z0-9._~-]{43,128}$/.test(verifier) &&
    createHash("sha256").update(verifier).digest("base64url") === challenge
  );
}

export function requestedScopes(input: unknown) {
  if (input === undefined || input === "") return personalScopes.join(" ");
  if (typeof input !== "string") return null;
  const scopes = [...new Set(input.trim().split(/\s+/))];
  return scopes.every((scope) => personalScopes.includes(scope))
    ? scopes.join(" ")
    : null;
}

export function checkOrigin(origin?: string) {
  if (origin === undefined) return true;
  return [
    issuer(),
    appOrigin(),
    ...(process.env.MEMOATO_MCP_ORIGINS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  ].includes(origin);
}
