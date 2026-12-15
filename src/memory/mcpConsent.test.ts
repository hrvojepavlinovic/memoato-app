// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMcpRequest, decideMcpRequest } from "./mcpConsent";
import { hashApiKeyToken } from "./apiKeys";
import { mcpResource } from "./mcpPolicy";

const db = vi.hoisted(() => ({
  mcpRequest: { findUnique: vi.fn(), deleteMany: vi.fn(), updateMany: vi.fn() },
  apiKey: { count: vi.fn() },
}));
vi.mock("wasp/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("wasp/server")>()),
  prisma: db,
}));
const requestId = "e81777c6-300e-4e16-bfc3-1a2ed8b2f6d5";
const context = { user: { id: "alice" } } as Parameters<
  typeof decideMcpRequest
>[1] & Parameters<typeof getMcpRequest>[1];
const request = {
  id: requestId,
  client: { name: "Test client" },
  redirectUri: "http://localhost:9001/return",
  resource: mcpResource(),
  state: "client&state",
  scope: "memory:read",
  userId: null,
};
beforeEach(() => {
  vi.clearAllMocks();
  db.mcpRequest.findUnique.mockResolvedValue({
    ...request,
    expiresAt: new Date(Date.now() + 10_000),
  });
  db.apiKey.count.mockResolvedValue(0);
  db.mcpRequest.updateMany.mockResolvedValue({ count: 1 });
});
describe("MCP consent", () => {
  it("only lets an authenticated account inspect an outstanding request", async () => {
    await expect(
      getMcpRequest({ requestId }, {} as typeof context),
    ).rejects.toMatchObject({ statusCode: 401 });
    expect(db.mcpRequest.findUnique).not.toHaveBeenCalled();
    await expect(getMcpRequest({ requestId }, context)).resolves.toEqual({
      name: "Test client",
      redirectUri: request.redirectUri,
      scopes: ["memory:read"],
    });
  });
  it("denies without issuing a code", async () => {
    const result = await decideMcpRequest({ requestId, allow: false }, context);
    expect(new URL(result.redirect).searchParams.get("error")).toBe(
      "access_denied",
    );
    expect(db.mcpRequest.deleteMany).toHaveBeenCalledOnce();
    expect(db.mcpRequest.updateMany).not.toHaveBeenCalled();
  });
  it("binds a one-time hashed code to the approving account and preserves state", async () => {
    const result = await decideMcpRequest({ requestId, allow: true }, context);
    const redirect = new URL(result.redirect);
    expect(redirect.searchParams.get("state")).toBe(request.state);
    const code = redirect.searchParams.get("code")!;
    expect(code).toHaveLength(43);
    expect(db.mcpRequest.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: requestId, userId: null },
      data: { userId: "alice", codeHash: hashApiKeyToken(code) },
    });
    db.mcpRequest.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      decideMcpRequest({ requestId, allow: true }, context),
    ).rejects.toMatchObject({ statusCode: 410 });
  });
  it.each([
    { expiresAt: new Date(0) },
    { userId: "alice" },
    { resource: "other" },
    { redirectUri: "https://unlisted.invalid/return" },
  ])("rejects an invalid or spent request", async (state) => {
    db.mcpRequest.findUnique.mockResolvedValueOnce({
      ...request,
      expiresAt: new Date(Date.now() + 10000),
      ...state,
    });
    await expect(
      decideMcpRequest({ requestId, allow: true }, context),
    ).rejects.toMatchObject({ statusCode: 410 });
    expect(db.mcpRequest.updateMany).not.toHaveBeenCalled();
  });
});
