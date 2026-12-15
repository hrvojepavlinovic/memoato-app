// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import {
  allowedCallback,
  checkOrigin,
  requestedScopes,
  validPkce,
} from "./mcpPolicy";
import { handleRpcRequest, mcpToolsForScopes } from "./mcp";
import { authenticateApiRequest } from "./ingest";

afterEach(() => vi.unstubAllEnvs());

describe("MCP connection policy", () => {
  it("only accepts explicit loopback ports or exact operator-configured HTTPS callbacks", () => {
    vi.stubEnv("MEMOATO_MCP_REDIRECT_URIS", "https://example.com/return");
    for (const uri of [
      "http://localhost:7123/callback",
      "http://127.0.0.1:7654/authorized",
      "http://[::1]:4000/finish",
      "https://example.com/return",
    ]) {
      expect(allowedCallback(uri)).toBe(true);
    }
    for (const uri of [
      "http://localhost/cb",
      "http://localhost.example.com:1234/cb",
      "https://example.com/unlisted",
      "http://localhost:9876/cb#x",
      "http://localhost:9876/cb?code=x",
      "http://user@localhost:1234/cb",
      "javascript:alert(1)",
      null,
      [],
    ]) {
      expect(allowedCallback(uri)).toBe(false);
    }
  });
  it("restricts browser origins without blocking native clients", () => {
    vi.stubEnv("MEMOATO_MCP_ORIGINS", "https://connected.example");
    expect(checkOrigin()).toBe(true);
    expect(checkOrigin("https://connected.example")).toBe(true);
    expect(checkOrigin("null")).toBe(false);
    expect(checkOrigin("https://connected.example.other")).toBe(false);
  });
  it("rejects workspace scopes and never expands a limited request", () => {
    expect(requestedScopes("memory:read")).toBe("memory:read");
    expect(requestedScopes("context:read")).toBeNull();
    expect(requestedScopes(["memory:read"])).toBeNull();
    expect(
      requestedScopes("memory:read raw_entry:write context:read"),
    ).toBeNull();
  });
  it("binds codes to the S256 proof", () => {
    const verifier = "a".repeat(43);
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    expect(validPkce(verifier, challenge)).toBe(true);
    expect(validPkce(verifier + "a", challenge)).toBe(false);
    expect(validPkce("short", challenge)).toBe(false);
  });
  it("isolates OAuth access tokens from the REST API and checks both expiries", async () => {
    const key = {
      id: "key",
      userId: "user",
      scope: "memory:read",
      mcpClientId: "client",
      accessExpiresAt: new Date(Date.now() + 70000),
      expiresAt: new Date(Date.now() + 78000),
    };
    const db = { apiKey: { findUnique: async () => key, update: vi.fn() } };
    const req = { headers: { authorization: "Bearer example" } };
    expect(await authenticateApiRequest(db, req)).toBeNull();
    expect(await authenticateApiRequest(db, req, "mcp")).toMatchObject({
      userId: "user",
    });
    key.accessExpiresAt = new Date(0);
    expect(await authenticateApiRequest(db, req, "mcp")).toBeNull();
    key.accessExpiresAt = new Date(Date.now() + 70000);
    key.expiresAt = new Date(0);
    expect(await authenticateApiRequest(db, req, "mcp")).toBeNull();
    expect(db.apiKey.update).toHaveBeenCalledOnce();
  });
});

describe("MCP protocol", () => {
  const auth = {
    userId: "test",
    apiKeyId: "key",
    scopes: ["raw_entry:write", "memory:read"],
  };
  const rpc = (method: string, params = {}) =>
    handleRpcRequest(auth, { jsonrpc: "2.0", id: 2, method, params });
  it("negotiates a supported version, acknowledges notifications and offers the right tools", async () => {
    expect(
      await rpc("initialize", { protocolVersion: "unknown" }),
    ).toMatchObject({ result: { protocolVersion: "2025-11-25" } });
    expect(
      await rpc("initialize", { protocolVersion: "2025-06-18" }),
    ).toMatchObject({ result: { protocolVersion: "2025-06-18" } });
    expect(
      await handleRpcRequest(auth, {
        jsonrpc: "2.0",
        method: "notifications/initialized",
      }),
    ).toBeNull();
    const available = mcpToolsForScopes(auth.scopes);
    expect(available).toHaveLength(5);
    expect(
      available.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name),
    ).toEqual(["memoato_create_entry"]);
    expect(await rpc("tools/list")).toMatchObject({
      result: { tools: available },
    });
    expect(
      await rpc("tools/call", { name: "memoato_build_context_packet" }),
    ).toMatchObject({ error: { code: -32003 } });
  });
  it.each([
    ["memoato_create_entry", { text: " " }],
    ["memoato_create_entry", { text: "Hello", userId: "someone-else" }],
    ["memoato_create_entry", { text: "Hello", labels: [{ kind: "context" }] }],
    ["memoato_create_entry", { text: "Hello", occurredAt: "not-a-date" }],
    ["memoato_search_entries", {}],
    ["memoato_search_entries", { query: " " }],
    ["memoato_summarize_metric", { metric: "steps", period: "bad" }],
    ["memoato_list_categories", { take: 1000 }],
    ["memoato_logging_guide", null],
  ])(
    "rejects invalid %s arguments before accessing data",
    async (name, args) => {
      expect(await rpc("tools/call", { name, arguments: args })).toMatchObject({
        error: { code: -32602 },
      });
    },
  );
});
