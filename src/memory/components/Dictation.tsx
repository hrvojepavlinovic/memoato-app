import { useEffect, useRef, useState } from "react";
import { Button } from "../../shared/components/Button";
import { AppIcon } from "../../shared/components/AppIcon";
import "./dictation.css";

type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type Recognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart?: () => void;
  onresult?: (event: { results: ArrayLike<SpeechResult> }) => void;
  onerror?: (event: { error: string }) => void;
  onend?: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognizer;
  webkitSpeechRecognition?: new () => Recognizer;
};

function preferredLanguage() {
  try {
    const saved = localStorage.getItem("memoato:dictation-language");
    if (saved && [navigator.language, "hr-HR", "en-US"].includes(saved))
      return saved;
  } catch {
    /* Preferences can be unavailable in private browsing. */
  }
  return navigator.language || "en-US";
}

function speechError(code: string) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access is blocked. Check your browser permissions or use keyboard dictation.";
    case "audio-capture":
      return "No microphone was available. Check your input device.";
    case "no-speech":
      return "No speech detected. Try again or keep typing.";
    case "language-not-supported":
      return "Your browser doesn't support this language. Try another language or keyboard dictation.";
    default:
      return "Dictation stopped. Try again or use the microphone on your keyboard.";
  }
}

export function Dictation({
  draft,
  update,
  disabled,
}: {
  draft: string;
  update: (text: string) => void;
  disabled: boolean;
}) {
  const browser = window as SpeechWindow;
  const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const dialog = useRef<HTMLDialogElement>(null);
  const current = useRef<Recognizer | null>(null);
  const [language, setLanguage] = useState(preferredLanguage);
  const [status, setStatus] = useState<
    "idle" | "starting" | "listening" | "stopping"
  >("idle");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");
  const active = status !== "idle";
  const combined = [draft, transcript.trim()].filter(Boolean).join("\n");
  const overLimit = combined.length > 4000;
  useEffect(
    () => () => {
      const recognition = current.current;
      current.current = null;
      recognition?.abort();
    },
    [],
  );

  function close() {
    const recognition = current.current;
    current.current = null;
    recognition?.abort();
    dialog.current?.close();
    setStatus("idle");
    setTranscript("");
    setError("");
  }
  function start() {
    if (!Speech || current.current) return;
    setError("");
    setStatus("starting");
    const previous = transcript.trim();
    try {
      const session = new Speech();
      current.current = session;
      session.lang = language;
      session.continuous = true;
      session.interimResults = true;
      session.onstart = () => {
        if (current.current === session) setStatus("listening");
      };
      session.onresult = ({ results }) => {
        if (current.current !== session) return;
        // Every result list includes prior final segments. Rebuild only this take.
        setTranscript(
          [previous, ...Array.from(results, (r) => r[0].transcript.trim())]
            .filter(Boolean)
            .join(" "),
        );
      };
      session.onend = () => {
        if (current.current !== session) return;
        current.current = null;
        setStatus("idle");
      };
      session.onerror = ({ error }) => {
        if (current.current !== session) return;
        current.current = null;
        setStatus("idle");
        setError(speechError(error));
      };
      session.start();
    } catch {
      current.current = null;
      setStatus("idle");
      setError(speechError("unavailable"));
    }
  }

  return (
    <>
      <button
        className="dictate-open"
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <AppIcon name="mic" /> Dictate
      </button>
      <dialog
        ref={dialog}
        className="voice-panel"
        aria-labelledby="voice-title"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <h2 id="voice-title">Dictate a note</h2>
        {!Speech ? (
          <>
            <p>
              Use your keyboard's microphone in the note field. This browser
              doesn't offer built-in speech recognition to Memoato.
            </p>
            <Button onClick={close}>Back to note</Button>
          </>
        ) : (
          <>
            <p>
              Your browser may send audio to its speech service. Memoato
              receives only the text you choose to save.
            </p>
            <select
              aria-label="Spoken language"
              value={language}
              disabled={active}
              onChange={(event) => {
                setLanguage(event.target.value);
                try {
                  localStorage.setItem(
                    "memoato:dictation-language",
                    event.target.value,
                  );
                } catch {
                  /* Keep the choice for this page. */
                }
              }}
            >
              {navigator.language &&
                !["en-US", "hr-HR"].includes(navigator.language) && (
                  <option value={navigator.language}>
                    Device language ({navigator.language})
                  </option>
                )}
              <option value="hr-HR">Hrvatski</option>
              <option value="en-US">English (US)</option>
            </select>
            <textarea
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              readOnly={active}
              rows={4}
              aria-label="Transcript"
              placeholder="Your words will appear here."
            />
            <p role="status">
              {status === "starting"
                ? "Waiting for microphone…"
                : status === "listening"
                  ? "Listening…"
                  : status === "stopping"
                    ? "Finishing…"
                    : transcript
                      ? "Review the text before adding it to your draft."
                      : ""}
            </p>
            {error && <p role="alert">{error}</p>}
            {overLimit && (
              <p role="alert">
                Shorten the transcript by {combined.length - 4000} characters to
                fit this note.
              </p>
            )}
            <div className="voice-choices">
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              {active ? (
                <Button
                  disabled={status !== "listening"}
                  onClick={() => {
                    setStatus("stopping");
                    current.current?.stop();
                  }}
                >
                  Stop
                </Button>
              ) : (
                <>
                  <Button
                    variant={transcript ? "ghost" : "primary"}
                    onClick={start}
                  >
                    <AppIcon name="mic" />
                    {transcript ? "Continue" : "Start dictation"}
                  </Button>
                  {transcript.trim() && (
                    <Button
                      disabled={overLimit}
                      onClick={() => {
                        update(combined);
                        close();
                        document
                          .getElementById("memoato-today-capture")
                          ?.focus();
                      }}
                    >
                      Use text
                    </Button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
