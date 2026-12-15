import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { Dictation } from "./Dictation";

class Speech {
  static current: Speech;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  lang = "";
  onstart!: () => void;
  onend!: () => void;
  onerror!: (e: { error: string }) => void;
  onresult!: (e: { results: { 0: { transcript: string } }[] }) => void;
  constructor() {
    Speech.current = this;
  }
}
beforeEach(() => {
  vi.stubGlobal("webkitSpeechRecognition", Speech);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.removeItem("memoato:dictation-language");
});
function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function open(draft = "Before") {
  const update = vi.fn();
  const view = render(
    <Dictation draft={draft} update={update} disabled={false} />,
  );
  // jsdom exposes dialog elements without the native open/close methods.
  const panel = view.container.querySelector("dialog")!;
  panel.showModal = () => {
    panel.open = true;
  };
  panel.close = () => {
    panel.open = false;
  };
  press("Dictate");
  return { update, view };
}
describe("Dictation", () => {
  it("waits for a user gesture and adds only reviewed text to the draft", () => {
    const { update } = open();
    fireEvent.change(screen.getByLabelText("Spoken language"), {
      target: { value: "hr-HR" },
    });
    expect(screen.getByText(/browser may send audio/)).toBeTruthy();
    press("Start dictation");
    const speech = Speech.current;
    expect(speech.lang).toBe("hr-HR");
    expect(speech.start).toHaveBeenCalledOnce();

    act(() => {
      speech.onstart();
      speech.onresult({ results: [{ 0: { transcript: "Prvi" } }] });
      speech.onresult({
        results: [
          { 0: { transcript: "Prvi" } },
          { 0: { transcript: "trajekt" } },
        ],
      });
    });
    press("Stop");
    expect(speech.stop).toHaveBeenCalledOnce();
    act(() => speech.onend());
    const text = screen.getByLabelText("Transcript");
    expect((text as HTMLTextAreaElement).value).toBe("Prvi trajekt");
    fireEvent.change(text, { target: { value: "Prvi trajekt." } });
    expect(update).not.toHaveBeenCalled();
    press("Use text");
    expect(update).toHaveBeenCalledWith("Before\nPrvi trajekt.");
  });
  it("cancels the recognizer and ignores later results on close", () => {
    const { update } = open();
    press("Start dictation");
    const speech = Speech.current;
    press("Cancel");
    expect(speech.abort).toHaveBeenCalledOnce();
    speech.onresult({ results: [{ 0: { transcript: "Late" } }] });
    press("Dictate");
    expect(
      (screen.getByLabelText("Transcript") as HTMLTextAreaElement).value,
    ).toBe("");
    expect(update).not.toHaveBeenCalled();
  });
  it("stops listening when the editor unmounts", () => {
    const { view } = open();
    press("Start dictation");
    view.unmount();
    expect(Speech.current.abort).toHaveBeenCalledOnce();
  });
  it("preserves the draft when permission is denied", () => {
    const { update } = open();
    press("Start dictation");

    act(() => Speech.current.onerror({ error: "not-allowed" }));
    expect(screen.getByRole("alert").textContent).toContain("blocked");
    expect(update).not.toHaveBeenCalled();
  });
  it("does not truncate long input", () => {
    const { update } = open("a".repeat(3999));
    fireEvent.change(screen.getByLabelText("Transcript"), {
      target: { value: "Vis" },
    });
    expect(screen.getByRole("alert").textContent).toContain("3 characters");
    press("Use text");
    expect(update).not.toHaveBeenCalled();
  });
  it("offers keyboard dictation if the browser lacks recognition", () => {
    vi.stubGlobal("webkitSpeechRecognition", undefined);
    open();
    expect(screen.getByText(/keyboard's microphone/)).toBeTruthy();
    expect(screen.queryByText("Start dictation")).toBeNull();
  });
});
