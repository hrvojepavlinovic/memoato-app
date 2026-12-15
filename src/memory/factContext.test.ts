// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { extractEntryFacts, parseCreateRawEntryRequest } from "./ingest";
import { buildEmbeddingSearchText } from "./embeddingQueue";
import { handleRpcRequest } from "./mcp";
import { searchMemoryEntries } from "./query";
import { explicitGift } from "./factContext";

vi.mock("wasp/server", () => ({ prisma: {}, HttpError: Error }));

const text =
  "3.11.2024. narucia san Maji radio R8 na shop.test za Božić 2025. Platija san 42 eura s dostavom jer sluša glazbu.";
const gift = {
  kind: "context",
  label: "Poklon",
  conceptKey: "family.gift",
  recipient: "Maja",
  item: "radio R8",
  occasion: "Božić",
  year: 2025,
  note: "Sluša glazbu",
  confidence: 0.98,
};
const purchase = {
  kind: "metric",
  label: "Radio",
  conceptKey: "finance.purchase",
  canonical: "Purchase",
  amount: 42,
  unit: "EUR",
  confidence: 0.98,
};
const body = { text, labels: [gift, purchase], labelsComplete: true };
function mockModel(facts: unknown[]) {
  vi.stubEnv("OPENROUTER_API_KEY", "test");
  const fetch = vi.fn(async () =>
    Response.json({
      choices: [
        { message: { content: JSON.stringify({ facts, unknowns: [] }) } },
      ],
    }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("context across logging and recall", () => {
  it("uses explicit complete client labels without a second extraction and keeps both facts searchable", async () => {
    const fetch = mockModel([]);
    const result = await extractEntryFacts(
      parseCreateRawEntryRequest(body),
      [],
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(result.parser).toBe("client");
    expect(result.facts).toMatchObject([
      { ...gift, domain: "family" },
      { ...purchase, domain: "finance" },
    ]);
    const entry = {
      id: "one",
      kind: "NOTE",
      rawText: text,
      rawMemoryFacts: result.facts.map((fact) => ({
        ...fact,
        status: "accepted",
        data: { fact },
      })),
    };
    const prisma = { event: { findMany: async () => [entry] } };
    for (const query of [
      "Maja božićni poklon 2025",
      "poklon Maji za Bozic",
      "gift Maja radio",
      "Maju 2025",
    ]) {
      const match = await searchMemoryEntries({
        prisma,
        userId: "test",
        body: { query },
      });
      expect(match.entries).toMatchObject([
        { id: "one", facts: [gift, purchase] },
      ]);
    }
    expect(buildEmbeddingSearchText(entry)).toContain("Maja");
  });

  it("recovers the occasion and recipient even if the model only returned the price", async () => {
    const fetch = mockModel([
      { ...purchase, unit: "EUR/item price, conceptKey: finance.purchase" },
      {
        kind: "context",
        label: "Daily routine",
        note: "explains the purchase",
        unit: "a long description, domain: work",
        confidence: 0.9,
      },
    ]);
    const result = await extractEntryFacts({ text }, []);
    expect(fetch).toHaveBeenCalledOnce();
    expect(result.facts.filter((f) => f.amount != null)).toMatchObject([
      purchase,
    ]);
    expect(result.facts.find((f) => f.label === "Daily routine")).toMatchObject(
      { conceptKey: "personal.daily-routine", unit: undefined },
    );
    expect(
      result.facts.find((f) => f.conceptKey === "family.gift"),
    ).toMatchObject({
      recipient: "Maji",
      occasion: "Božić",
      year: 2025,
      item: "radio R8",
    });
  });

  it("keeps a detailed purchase instead of the catalog placeholder and retains distinct recipients", async () => {
    mockModel([gift, { ...gift, recipient: "Iva" }, purchase]);
    const result = await extractEntryFacts(
      { text: "Kupila sam dva radija za Maju i Ivu." },
      [],
    );
    expect(
      result.facts.filter((f) => f.conceptKey === "finance.purchase"),
    ).toMatchObject([purchase]);
    expect(
      result.facts
        .filter((f) => f.conceptKey === "family.gift")
        .map((f) => f.recipient),
    ).toEqual(["Maja", "Iva"]);
  });

  it("counts a purchase only once across partial client and model labels", async () => {
    mockModel([
      { ...gift, kind: "metric", amount: 42, unit: "EUR" },
      { ...purchase, item: "radio" },
    ]);
    const result = await extractEntryFacts(
      parseCreateRawEntryRequest({
        text,
        labels: [{ ...purchase, canonical: undefined }],
      }),
      [],
    );
    expect(result.facts.filter((f) => f.amount != null)).toHaveLength(1);
    expect(result.facts.find((f) => f.conceptKey === "family.gift")?.kind).toBe(
      "context",
    );
  });

  it("does not turn a negated purchase into an accepted transaction", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const result = await extractEntryFacts(
      { text: "Nisam kupila Emi knjigu za rođendan." },
      [],
    );
    expect(result.facts.map((f) => f.conceptKey)).toEqual(["personal.note"]);
  });

  it("falls back for incomplete or uncertain labels", async () => {
    const fetch = mockModel([gift, purchase]);
    for (const input of [
      { ...body, labels: [] },
      { ...body, labelsComplete: false },
      { ...body, labels: [{ ...gift, confidence: 0.3 }] },
    ]) {
      await extractEntryFacts(parseCreateRawEntryRequest(input), []);
    }
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("can recover a clearly stated gift and single payment locally", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const result = await extractEntryFacts({ text }, []);
    expect(result.facts.map((f) => f.conceptKey).sort()).toEqual([
      "family.gift",
      "finance.purchase",
    ]);
    expect(result.facts.find((f) => f.amount != null)).toMatchObject({
      amount: 42,
      unit: "EUR",
    });
    const budget = await extractEntryFacts(
      { text: text.replace("Platija san", "Budžet je") },
      [],
    );
    expect(budget.facts.some((f) => f.amount != null)).toBe(false);
  });

  it("avoids guessing an occasion year from a purchase date", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const result = await extractEntryFacts(
      { text: "12.3.2023. Kupila sam Emi knjigu za rođendan." },
      [],
    );
    expect(
      result.facts.find((f) => f.conceptKey === "family.gift"),
    ).toMatchObject({ recipient: "Emi", year: undefined });
  });
  it.each([
    "Možda bi kupio knjigu za Božić.",
    "Nisam kupila Emi knjigu za rođendan.",
    "Budžet za poklon je 50 eura.",
    "Kupila sam kavu za Božić.",
    "Naručila sam Maji šal ili kapu za Božić.",
  ])("does not infer a gift from %s", (input) => {
    expect(explicitGift(input)).toBeUndefined();
  });

  it("accepts the new MCP request and persists the actual calendar date and client intent", async () => {
    vi.useFakeTimers();
    const { prisma } = await import("wasp/server");
    const create = vi.fn(async () => ({ id: "one" }));
    const db = { event: { create }, memoryProcessingRun: { create: vi.fn() } };
    const transaction = async (fn: (tx: typeof db) => unknown) => fn(db);
    const auth = {
      userId: "test",
      apiKeyId: "test",
      scopes: ["raw_entry:write"],
    };
    const original = prisma.$transaction;
    try {
      Object.assign(prisma, { $transaction: transaction });
      const occurredAt = new Date(2024, 10, 3, 0, 15);
      const rpc = await handleRpcRequest(auth, {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "memoato_create_entry",
          arguments: { ...body, occurredAt: occurredAt.toISOString() },
        },
      });
      expect(rpc).toMatchObject({ result: { content: [{ type: "text" }] } });
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            rawText: text,
            occurredOn: new Date("2024-11-03T00:00:00Z"),
            data: expect.objectContaining({
              memoatoMemory: expect.objectContaining({
                labelsComplete: true,
                clientLabels: [
                  expect.objectContaining(gift),
                  expect.objectContaining(purchase),
                ],
              }),
            }),
          }),
        }),
      );
    } finally {
      Object.assign(prisma, { $transaction: original });
    }
  });
});
