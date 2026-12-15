import { randomBytes } from "node:crypto";
import { HttpError, prisma } from "wasp/server";
import type { DecideMcpRequest, GetMcpRequest } from "wasp/server/operations";
import { hashApiKeyToken } from "./apiKeys";
import { allowedCallback, mcpResource } from "./mcpPolicy";

type RequestId = { requestId: string };

async function pending(requestId: string) {
  if (typeof requestId !== "string" || !/^[0-9a-f-]{36}$/.test(requestId))
    throw new HttpError(400);
  const request = await prisma.mcpRequest.findUnique({
    where: { id: requestId },
    include: { client: true },
  });
  if (
    !request ||
    request.expiresAt <= new Date() ||
    request.userId ||
    request.resource !== mcpResource() ||
    !allowedCallback(request.redirectUri)
  ) {
    throw new HttpError(410, "Start a new connection from your AI app.");
  }
  return request;
}

export const getMcpRequest: GetMcpRequest<
  RequestId,
  {
    name: string;
    redirectUri: string;
    scopes: string[];
  }
> = async ({ requestId }, context) => {
  if (!context.user) throw new HttpError(401);
  const request = await pending(requestId);
  return {
    name: request.client.name,
    redirectUri: request.redirectUri,
    scopes: request.scope.split(" "),
  };
};

export const decideMcpRequest: DecideMcpRequest<
  RequestId & { allow: boolean },
  { redirect: string }
> = async ({ requestId, allow }, context) => {
  if (!context.user) throw new HttpError(401);
  const request = await pending(requestId);
  const redirect = new URL(request.redirectUri);
  if (request.state) redirect.searchParams.set("state", request.state);
  const where = { id: requestId, userId: null, expiresAt: { gt: new Date() } };
  if (allow !== true) {
    await prisma.mcpRequest.deleteMany({ where });
    redirect.searchParams.set("error", "access_denied");
  } else {
    const active = await prisma.apiKey.count({
      where: {
        userId: context.user.id,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });
    if (active >= 10)
      throw new HttpError(
        400,
        "Revoke a connection in Profile before adding another.",
      );
    const code = randomBytes(32).toString("base64url");
    const approved = await prisma.mcpRequest.updateMany({
      where,
      data: {
        userId: context.user.id,
        codeHash: hashApiKeyToken(code),
        expiresAt: new Date(Date.now() + 90_000),
      },
    });
    if (!approved.count)
      throw new HttpError(410, "Request expired or already used.");
    redirect.searchParams.set("code", code);
  }
  return { redirect: redirect.toString() };
};
