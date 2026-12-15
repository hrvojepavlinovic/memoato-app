# Dev setup

## Database (Postgres + Recall extensions)

Memoato uses PostgreSQL as its source of truth and Recall engine. Install the `vector` extension package for the same PostgreSQL major version before running migrations. `unaccent` and `pg_trgm` are bundled PostgreSQL extensions and are enabled by the migration.

On macOS with Homebrew:

```bash
brew install postgresql@18 pgvector
```

On Linux, install a current pgvector package for the server's PostgreSQL major version or build the extension from its official source. Do this before deployment; `CREATE EXTENSION vector` intentionally fails instead of leaving a half-working Recall schema.

On some servers it’s convenient to use passwordless local connections over the Postgres UNIX socket (peer auth).

Example socket setup:

- Socket dir: `/var/run/postgresql`
- Role: (your local Unix user, via peer auth)
- Database: `memoato`

Quick checks:

```bash
psql -d memoato -c 'select current_user, current_database();'
```

Wasp/Prisma uses `DATABASE_URL`:

```bash
cp .env.server.example .env.server
```

## Wasp workflow

```bash
# 1) Apply schema migrations
wasp db migrate-dev

# 2) Start dev server (client + server)
wasp start
```

## Google auth (optional)

If you want "Continue with Google" on login and signup, set:

- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.server`

In Google Cloud Console, configure:

- Authorized JavaScript origins:
  - `http://localhost:3000`
- Authorized redirect URIs:
  - `http://localhost:3001/auth/google/callback`

For production, use your `WASP_WEB_CLIENT_URL` and `WASP_SERVER_URL` equivalents, e.g.:

- `https://app.memoato.com`
- `https://api.memoato.com/auth/google/callback`

## Remote MCP

The public site and web client share `src/onboarding/setupPrompt.ts`. Copying
the prompt never copies a key or activates a grant. For direct CLI setup run
`codex mcp add memoato --url https://api.memoato.com/mcp`. If needed, use
`codex mcp login memoato`, review the client and callback, then approve or deny.
Start a new chat if your client loads tools at startup. Save a sample with
`memoato_create_entry` and check its date and source with `memoato_search_entries`.

Before saving, fetch `memoato_logging_guide` and `memoato_list_categories`.
Preserve the original text. Describe each distinct event with a label,
a reusable domain.topic key, and a context object. Roles and predicates are
free text, so a new topic requires no server rule or category. Include the
state and a short verbatim evidence span. Entities, relations, time, place,
reasons, outcomes, alternatives and recall keywords are optional. Keep
non-realized quantities in the evidence and specify their quantityRole.
Only actual observations contribute to numeric totals.

With complete, confident labels, `labelsComplete: true` skips server model
extraction. For partial labels or prose the server can call its configured
OpenRouter model, even on a short message. Search indexing runs separately.
Context is stored on the fact. Older flat labels remain readable. Changing
the parser does not reprocess historical entries. If the model is unavailable,
unsupported prose is kept as a note and can be reprocessed later.

The remote server uses stateless Streamable HTTP, JSON responses and OAuth
authorization code with S256 PKCE. Use HTTPS in production. Set WASP_SERVER_URL
to the API origin and WASP_WEB_CLIENT_URL to the web origin. Verify discovery at
`/.well-known/oauth-protected-resource/mcp` and
`/.well-known/oauth-authorization-server` on the API. The migration adds
registration, consent and refresh records plus nullable fields on ApiKey.

Public native clients can register an exact HTTP loopback address with a port.
For hosted clients, explicitly configure the exact trusted HTTPS callbacks in
MEMOATO_MCP_REDIRECT_URIS. For browser requests, set MEMOATO_MCP_ORIGINS to
trusted origins. Both variables take comma-separated values. A client with
custom headers can use a scoped bearer key in its private settings. Keep
credentials out of prompts and logs.

Personal OAuth supports `raw_entry:write` and `memory:read`. The project
Context pilot has a separate grant. Requests last ten minutes, codes last
90 seconds, and access tokens last one hour. Refresh rotates tokens within a
30-day grant. Reuse of a spent refresh token revokes that connection. Revoke
individual connections in Profile → AI & API. Existing private keys still work.

## Measuring activation

Run `scripts/activation.sql` on a read-only database connection. Compare
accounts in complete weekly cohorts, OAuth grants, first-day cloud notes and
repeat writing in days 8 through 14. A person can use both input methods.
Incomplete cohorts have a blank return count. Local-only activity, deleted
records and recall without a new note are outside this report.

## Raw-entry MCP ingest (optional)

Memoato can accept private raw life-log entries from a local MCP server or automation.

Recommended auth:

1. Sign in to Memoato.
2. Open Profile.
3. Create an API key under AI & API.
4. Copy the key once and use it as `MEMOATO_MCP_TOKEN` in the local MCP server.

Select logging access for this workflow. API keys are stored as hashes and support revocation and expiry.

Legacy server env bootstrap is still supported:

```bash
MEMOATO_MCP_TOKEN="generate-a-long-random-token"
MEMOATO_MCP_USER_EMAIL="you@example.com"
```

Use exactly one user selector when using the legacy server env token:

- `MEMOATO_MCP_USER_ID`
- `MEMOATO_MCP_USER_EMAIL`
- `MEMOATO_MCP_USERNAME`

Optional background interpretation via OpenRouter:

```bash
OPENROUTER_API_KEY="..."
MEMOATO_AI_MODEL="google/gemini-3.1-flash-lite"
MEMOATO_AI_FALLBACK_MODEL="openai/gpt-4.1-mini"
MEMOATO_EMBEDDING_MODEL="openai/text-embedding-3-small"
MEMOATO_EMBEDDING_DIMENSIONS="1024"
MEMOATO_EMBEDDING_VERSION="memory-search-v2-openai-small"
```

Do not commit real values. The API endpoint is:

```http
POST /api/raw-entry
Authorization: Bearer <MEMOATO_MCP_TOKEN>
Content-Type: application/json
```

Payload:

```json
{
  "text": "Odradia sobnu biciklu 10 min, 2x10 listove i 2x2 zgibove",
  "occurredAt": "2026-06-08T15:17:00+02:00",
  "source": "mcp"
}
```

The server always stores the raw note and a durable processing run in one transaction before interpretation starts. Local deterministic extraction runs first. OpenRouter is called only when the local reading is empty, uncertain, or a longer entry appears to contain multiple facts. A timeout or provider failure cannot remove the original entry.

The same OpenRouter key enables semantic Recall. Recall returns PostgreSQL word/fuzzy matches first and refines them with meaning in a second, non-blocking request, so a slow provider never holds the evidence screen open. Query embeddings are cached in-process; the search projection and embedding worker remain independent of raw-entry processing. Failed vectors are safely retried. Keep the embedding dimensions aligned with the `vector(1024)` migration. Changing the model should also change `MEMOATO_EMBEDDING_VERSION` and trigger a controlled backfill.

Local MCP server:

```bash
cd tools/memoato-mcp
npm install
npm run build
MEMOATO_API_ORIGIN="https://api.memoato.com" MEMOATO_MCP_TOKEN="..." node dist/server.js
```
