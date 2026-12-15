import { useId, useRef, useState } from "react";
import { copyPublicText, setupPrompt } from "./setupPrompt";
import { AppIcon } from "../shared/components/AppIcon";

export function PromptButton() {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const [show, setShow] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const text = setupPrompt();
  async function copy() {
    if (await copyPublicText(text)) {
      setStatus("copied");
    } else {
      setShow(true);
      setStatus("manual");
      requestAnimationFrame(() => {
        area.current?.focus();
        area.current?.select();
      });
    }
  }

  return (
    <div className="memoato-prompt">
      <div className="prompt-controls">
        <button type="button" className="prompt-copy" onClick={copy}>
          <AppIcon name={status === "copied" ? "check" : "copy"} />
          {status === "copied" ? "Prompt copied" : "Copy setup prompt"}
        </button>
        <button
          type="button"
          className="prompt-toggle"
          onClick={() => setShow(!show)}
          aria-expanded={show}
          aria-controls={id}
        >
          {show ? "Hide prompt" : "View prompt"}
        </button>
      </div>
      <p role="status">
        {status === "copied"
          ? "Paste into Codex, then sign in and review access. Open a new chat if your tools need to reload."
          : status === "manual"
            ? "Select the text and choose Copy, or press Ctrl+C or ⌘C."
            : ""}
      </p>
      <textarea
        hidden={!show}
        ref={area}
        id={id}
        rows={7}
        aria-label="Setup prompt"
        readOnly
        value={text}
      />
    </div>
  );
}
