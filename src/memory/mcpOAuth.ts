import { randomBytes } from "node:crypto";
import express, { type Express, type Response } from "express";
import { prisma } from "wasp/server";
import { getApiKeyPrefix, hashApiKeyToken } from "./apiKeys";
import {
  allowedCallback,
  appOrigin,
  checkOrigin,
  issuer,
  mcpResource,
  personalScopes,
  requestedScopes,
  validPkce,
} from "./mcpPolicy";

const hour = 3600;
const day = 86_400_000;
const secret = (prefix: string) =>
  prefix + randomBytes(32).toString("base64url");
const grants = ["authorization_code", "refresh_token"];
const fail = (res: Response, error: string) => {
  res.status(400).json({ error });
};

function tokens() {
  const access_token = secret("memoato_mcp_");
  const refresh_token = secret("memoato_refresh_");
  return {
    result: {
      access_token,
      refresh_token,
      token_type: "Bearer",
      expires_in: hour,
    },
    access: {
      tokenHash: hashApiKeyToken(access_token),
      tokenPrefix: getApiKeyPrefix(access_token),
      accessExpiresAt: new Date(Date.now() + hour * 1000),
    },
    refresh: { hash: hashApiKeyToken(refresh_token) },
  };
}

async function exchange(body: Record<string, string>) {
  if (!body.code || !body.redirect_uri || !body.code_verifier) return null;
  const codeHash = hashApiKeyToken(body.code);
  const grant = await prisma.mcpRequest.findUnique({
    where: { codeHash },
    include: { client: true },
  });
  if (
    !grant ||
    !grant.userId ||
    grant.expiresAt <= new Date() ||
    grant.resource !== mcpResource() ||
    grant.clientId !== body.client_id ||
    grant.redirectUri !== body.redirect_uri ||
    !allowedCallback(grant.redirectUri) ||
    !validPkce(body.code_verifier, grant.challenge)
  )
    return null;
  const userId = grant.userId;
  const issued = tokens();
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.mcpRequest.deleteMany({
      where: { codeHash, expiresAt: { gt: new Date() } },
    });
    if (!claimed.count) return null;
    await tx.apiKey.create({
      data: {
        userId,
        name: "MCP · " + grant.client.name,
        scope: grant.scope,
        mcpClientId: grant.clientId,
        expiresAt: new Date(Date.now() + 30 * day),
        ...issued.access,
        refreshTokens: { create: issued.refresh },
      },
    });
    return { ...issued.result, scope: grant.scope };
  });
}

// Keep consumed hashes until the grant expires so a replay revokes the whole connection.
async function rotate(body: Record<string, string>) {
  if (!body.refresh_token) return null;
  const hash = hashApiKeyToken(body.refresh_token);
  const issued = tokens();
  return prisma.$transaction(async (tx) => {
    const old = await tx.mcpRefreshToken.findUnique({
      where: { hash },
      include: { apiKey: true },
    });
    const key = old?.apiKey;
    if (
      !key ||
      key.mcpClientId !== body.client_id ||
      key.revokedAt ||
      !key.expiresAt ||
      key.expiresAt <= new Date()
    )
      return null;
    if (body.scope && requestedScopes(body.scope) !== key.scope) return null;
    const consumed = await tx.mcpRefreshToken.updateMany({
      where: { hash, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (!consumed.count) {
      await tx.apiKey.updateMany({
        where: { id: key.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return null;
    }
    const updated = await tx.apiKey.updateMany({
      where: { id: key.id, revokedAt: null, expiresAt: { gt: new Date() } },
      data: issued.access,
    });
    if (!updated.count) return null;
    await tx.mcpRefreshToken.create({
      data: { ...issued.refresh, apiKeyId: key.id },
    });
    return { ...issued.result, scope: key.scope };
  });
}

export function addMcpOAuth(app: Express) {
  app.get(
    [
      "/.well-known/oauth-protected-resource/mcp",
      "/.well-known/oauth-protected-resource",
    ],
    (_req, res) => {
      res.set("Access-Control-Allow-Origin", "*").json({
        resource: mcpResource(),
        authorization_servers: [issuer()],
        scopes_supported: personalScopes,
        bearer_methods_supported: ["header"],
        resource_name: "Memoato",
      });
    },
  );
  app.get("/.well-known/oauth-authorization-server", (_req, res) => {
    res.set("Access-Control-Allow-Origin", "*").json({
      issuer: issuer(),
      authorization_endpoint: issuer() + "/oauth/authorize",
      registration_endpoint: issuer() + "/oauth/register",
      token_endpoint: issuer() + "/oauth/token",
      scopes_supported: personalScopes,
      response_types_supported: ["code"],
      grant_types_supported: grants,
      token_endpoint_auth_methods_supported: ["none"],
      code_challenge_methods_supported: ["S256"],
    });
  });
  app.use("/oauth", (req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    if (req.method !== "GET" && !checkOrigin(req.headers.origin)) {
      res.status(403).json({ error: "invalid_origin" });
      return;
    }
    if (req.headers.origin && checkOrigin(req.headers.origin)) {
      res.set({
        "Access-Control-Allow-Origin": req.headers.origin,
        "Access-Control-Allow-Headers": "Content-Type",
      });
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.post(
    "/oauth/register",
    express.json({ limit: "8kb" }),
    async (req, res) => {
      const { redirect_uris, client_name, token_endpoint_auth_method } =
        req.body ?? {};
      if (
        !Array.isArray(redirect_uris) ||
        !redirect_uris.length ||
        redirect_uris.length > 8 ||
        !redirect_uris.every(allowedCallback)
      )
        return fail(res, "invalid_redirect_uri");
      if (token_endpoint_auth_method && token_endpoint_auth_method !== "none")
        return fail(res, "invalid_client_metadata");
      const name =
        typeof client_name === "string" &&
        /^[\p{L}\p{N} ._()/-]{1,60}$/u.test(client_name.trim())
          ? client_name.trim()
          : "MCP client";
      const client = await prisma.mcpClient.create({
        data: { name, redirects: redirect_uris },
      });
      res.status(201).json({
        client_id: client.id,
        client_name: client.name,
        redirect_uris,
        token_endpoint_auth_method: "none",
        grant_types: grants,
        response_types: ["code"],
        scope: personalScopes.join(" "),
      });
    },
  );
  app.get("/oauth/authorize", async (req, res) => {
    const {
      client_id,
      redirect_uri,
      code_challenge,
      code_challenge_method,
      response_type,
      state = "",
      resource,
      scope,
    } = req.query;
    if (
      typeof client_id !== "string" ||
      !allowedCallback(redirect_uri) ||
      typeof state !== "string" ||
      state.length > 1024 ||
      typeof code_challenge !== "string" ||
      !/^[a-zA-Z0-9_-]{43}$/.test(code_challenge) ||
      code_challenge_method !== "S256" ||
      response_type !== "code"
    )
      return fail(res, "invalid_request");
    if (resource !== undefined && resource !== mcpResource())
      return fail(res, "invalid_target");
    const requested = requestedScopes(scope);
    if (!requested) return fail(res, "invalid_scope");
    const client = await prisma.mcpClient.findUnique({
      where: { id: client_id },
    });
    if (!client?.redirects.includes(redirect_uri))
      return fail(res, "invalid_client");
    const request = await prisma.mcpRequest.create({
      data: {
        clientId: client.id,
        redirectUri: redirect_uri,
        challenge: code_challenge,
        state,
        resource: mcpResource(),
        scope: requested,
        expiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });
    res.redirect(302, appOrigin() + "/connect?request=" + request.id);
  });
  app.post(
    "/oauth/token",
    express.urlencoded({ extended: false, limit: "8kb", parameterLimit: 16 }),
    async (req, res) => {
      const body = req.body;
      if (
        !body?.client_id ||
        !Object.values(body).every((value) => typeof value === "string")
      )
        return fail(res, "invalid_request");
      if (body.resource !== undefined && body.resource !== mcpResource())
        return fail(res, "invalid_target");
      if (!grants.includes(body.grant_type))
        return fail(res, "unsupported_grant_type");
      const result =
        body.grant_type === "authorization_code"
          ? await exchange(body)
          : await rotate(body);
      if (!result) return fail(res, "invalid_grant");
      res.json(result);
    },
  );

  // Registration is public. Bound the lifetime of unused registrations and spent secrets.
  async function prune() {
    const now = new Date();
    await prisma.mcpRequest.deleteMany({ where: { expiresAt: { lt: now } } });
    const cutoff = new Date(Date.now() - 90 * day);
    await prisma.$executeRaw`
      DELETE FROM "McpClient" c
      WHERE c."createdAt" < ${cutoff}
        AND NOT EXISTS (SELECT 1 FROM "McpRequest" r WHERE r."clientId" = c.id)
        AND NOT EXISTS (SELECT 1 FROM "ApiKey" k WHERE k."mcpClientId" = c.id AND k."createdAt" >= ${cutoff})`;
    await prisma.mcpRefreshToken.deleteMany({
      where: {
        apiKey: {
          OR: [{ revokedAt: { not: null } }, { expiresAt: { lt: now } }],
        },
      },
    });
  }
  setInterval(
    () => void prune().catch(() => console.warn("MCP cleanup failed")),
    hour * 1000,
  ).unref();
}
