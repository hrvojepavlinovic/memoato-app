-- AlterTable
ALTER TABLE "ApiKey" ADD COLUMN     "accessExpiresAt" TIMESTAMP(3),
ADD COLUMN     "mcpClientId" TEXT;

-- CreateTable
CREATE TABLE "McpClient" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "redirects" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpClient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpRequest" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT,
    "codeHash" TEXT,

    CONSTRAINT "McpRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpRefreshToken" (
    "hash" TEXT NOT NULL,
    "apiKeyId" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "McpRefreshToken_pkey" PRIMARY KEY ("hash")
);

-- CreateIndex
CREATE INDEX "McpClient_createdAt_idx" ON "McpClient"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "McpRequest_codeHash_key" ON "McpRequest"("codeHash");

-- CreateIndex
CREATE INDEX "McpRequest_expiresAt_idx" ON "McpRequest"("expiresAt");

-- CreateIndex
CREATE INDEX "McpRequest_clientId_idx" ON "McpRequest"("clientId");

-- CreateIndex
CREATE INDEX "McpRefreshToken_apiKeyId_idx" ON "McpRefreshToken"("apiKeyId");

-- AddForeignKey
ALTER TABLE "McpRequest" ADD CONSTRAINT "McpRequest_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "McpClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpRequest" ADD CONSTRAINT "McpRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpRefreshToken" ADD CONSTRAINT "McpRefreshToken_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey"("id") ON DELETE CASCADE ON UPDATE CASCADE;
