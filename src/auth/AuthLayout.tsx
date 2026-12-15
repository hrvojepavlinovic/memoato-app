import { useSearchParams } from "react-router-dom";
import { pendingConnection } from "../onboarding/connectionReturn";
import { PromptButton } from "../onboarding/PromptButton";

export function AuthLayout({ children }: React.PropsWithChildren) {
  const [params] = useSearchParams();
  const connecting = Boolean(params.get("request") || pendingConnection());
  return (
    <div className="memoato-auth-layout">
      <section className="memoato-auth-intro" aria-labelledby="auth-intro-title">
        <img className="memoato-auth-image" src="/vis.webp" width="1200" height="900" alt="" />
        <h1 id="auth-intro-title">{connecting ? "Connect your cloud memory." : "One note. Any future chat."}</h1>
        <p>{connecting ? "Sign in to see the client and the permissions it requested." : "Write here or ask your AI to save a detail. Find it again with the original note and date."}</p>
        {!connecting && <PromptButton />}
      </section>
      <section className="memoato-auth-form-region" aria-label="Account access">
        {connecting && <p className="memoato-return-notice">After sign-in you can review or deny the connection. Signing in alone grants no access.</p>}
        <div className="memoato-auth">{children}</div>
        <p className="memoato-auth-privacy">
          <a href="https://memoato.com/privacy-first">How privacy works</a>
          {!connecting && <> · <a href="/connect">Connect an AI client</a></>}
        </p>
      </section>
    </div>
  );
}
