import React from "react";
import { cleanup, render, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PromptButton } from "./PromptButton";
import { setupPrompt } from "./setupPrompt";
import {
  forgetConnection,
  pendingConnection,
  rememberConnection,
} from "./connectionReturn";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

it("copies the public setup only, with an explicit read and write check", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<PromptButton />);
  fireEvent.click(screen.getByText("Copy setup prompt"));
  expect(await screen.findByText("Prompt copied")).toBeTruthy();
  expect(writeText).toHaveBeenCalledWith(setupPrompt());
  expect(setupPrompt()).toContain(
    "codex mcp add memoato --url https://api.memoato.com/mcp",
  );
  expect(setupPrompt()).toContain("memoato_create_entry");
  expect(setupPrompt()).toContain("memoato_search_entries");
  expect(setupPrompt()).not.toMatch(/Bearer |memoato_live_|cookie|curl /i);
});

it("makes the full prompt accessible if copy is unavailable", async () => {
  vi.stubGlobal("navigator", {
    clipboard: {
      writeText: async () => {
        throw Error("Blocked");
      },
    },
  });
  render(<PromptButton />);
  fireEvent.click(screen.getByText("Copy setup prompt"));
  const text = (await screen.findByRole("textbox")) as HTMLTextAreaElement;
  expect(text.value).toBe(setupPrompt());
  expect(text.readOnly).toBe(true);
  expect(screen.getByRole("status").textContent).toContain("Select the text");
  fireEvent.click(screen.getByText("Hide prompt"));
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("only resumes a pending consent sheet for ten minutes and never accepts a URL", () => {
  vi.useFakeTimers();
  const id = "839873fa-1885-1234-830a-f880cf541392";
  rememberConnection("https://example.org/");
  expect(pendingConnection()).toBeNull();
  rememberConnection(id);
  expect(pendingConnection()).toBe(id);
  vi.advanceTimersByTime(600001);
  expect(pendingConnection()).toBeNull();
  rememberConnection(id);
  forgetConnection(id);
  expect(pendingConnection()).toBeNull();
});
