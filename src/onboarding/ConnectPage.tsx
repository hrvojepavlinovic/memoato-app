import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "wasp/client/auth";
import {
  decideMcpRequest,
  getMcpRequest,
  useQuery,
} from "wasp/client/operations";
import { Button } from "../shared/components/Button";
import { usePrivacy } from "../privacy/PrivacyProvider";
import { LoginPage } from "../auth/email/LoginPage";
import { completeOnboarding } from "./progress";
import { forgetConnection, rememberConnection } from "./connectionReturn";
import { PromptButton } from "./PromptButton";
import { mcpEndpoint } from "./setupPrompt";

export function ConnectPage() {
  const [params] = useSearchParams();
  const requestId = params.get("request");
  const { data: user, isLoading } = useAuth();
  const privacy = usePrivacy();
  useEffect(() => {
    if (!requestId || isLoading) return;
    if (!user) rememberConnection(requestId);
    else forgetConnection(requestId);
  }, [requestId, isLoading, user]);

  if (isLoading)
    return (
      <p className="connection-view" role="status">
        Checking your account…
      </p>
    );
  if (requestId && !user) return <LoginPage />;
  if (requestId && user)
    return (
      <Consent
        requestId={requestId}
        account={user.email || user.username}
        key={requestId}
      />
    );
  return (
    <div className="connection-view">
      <h1>Connect your AI</h1>
      {privacy.mode === "cloud" ? (
        <>
          <p>
            Paste this prompt into Codex. Sign in here when prompted, then
            choose whether to share your cloud memory.
          </p>
          <PromptButton />
          <h2>After connecting</h2>
          <p>
            Say "Remember I like a window seat." In a new chat, ask "Which seat
            do I like?" Check the date and source against your saved note.
          </p>
          <h2>Other MCP clients</h2>
          <p>
            Add <code>{mcpEndpoint}</code> as a remote server in your client.
            For manual setup, put a scoped API key in its private connection
            settings. Never paste a key into chat.
          </p>
          <a href="https://memoato.com/help#connect-mcp">
            Read the setup guide
          </a>
        </>
      ) : (
        <p>
          MCP works with cloud memory. Your local or encrypted entries stay
          separate. You can keep writing here without connecting an AI client.
        </p>
      )}
      <div className="connection-links">
        {user && <Link to="/profile#ai">Manage access</Link>}
        <Link
          to={user ? "/" : "/login"}
          onClick={() => user && completeOnboarding()}
        >
          Continue in the web app
        </Link>
      </div>
    </div>
  );
}

function Consent({
  requestId,
  account,
}: {
  requestId: string;
  account: string;
}) {
  const request = useQuery(getMcpRequest, { requestId }, { retry: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { mode } = usePrivacy();
  async function decide(allow: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await decideMcpRequest({ requestId, allow });
      if (allow) completeOnboarding();
      window.location.replace(result.redirect);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not finish connecting. Restart setup in your client.",
      );
      setBusy(false);
    }
  }
  if (request.isLoading)
    return (
      <p className="connection-view" role="status">
        Checking the request…
      </p>
    );
  if (request.isError || !request.data)
    return (
      <div className="connection-view">
        <h1>Connection unavailable</h1>
        <p role="alert">
          This request may have expired or already been used. Start a new
          connection in your AI client.
        </p>
        <Link to="/connect">Back to setup</Link>
      </div>
    );
  const { name, scopes, redirectUri } = request.data;
  const blocked = mode !== "cloud" || window.top !== window.self;
  return (
    <section className="connection-view" aria-labelledby="consent-title">
      <h1 id="consent-title">Allow access to Memoato?</h1>
      <p>
        A client named <strong>{name}</strong> wants to connect to{" "}
        <strong>{account}</strong>. Only continue if you just started this
        request. The client supplies its own name.
      </p>
      <h2>Requested permissions</h2>
      <ul>
        {scopes.includes("memory:read") && (
          <li>
            Search your cloud memory, read original notes and summarize metrics.
          </li>
        )}
        {scopes.includes("raw_entry:write") && (
          <li>
            Read your categories, save new cloud notes and create categories.
          </li>
        )}
      </ul>
      <p>
        The client and its AI provider may process the information they receive.
        This access lasts up to 30 days. Revoke it anytime in{" "}
        <Link to="/profile#ai">Profile → AI &amp; API</Link>.
      </p>
      <p>
        Return address <code dir="ltr">{redirectUri}</code>
      </p>
      {blocked && (
        <p role="alert">
          Open Memoato directly in Cloud mode to connect. Local and encrypted
          entries stay separate.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="prompt-controls">
        <Button disabled={busy || blocked} onClick={() => void decide(true)}>
          Allow access
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => void decide(false)}
        >
          Deny
        </Button>
      </div>
    </section>
  );
}
