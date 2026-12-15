// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { extractEntryFacts, parseCreateRawEntryRequest } from "./ingest";
import { buildEmbeddingSearchText } from "./embeddingQueue";
import { handleRpcRequest } from "./mcp";
import { searchMemoryEntries } from "./query";
import { normalizeMemoryFactLabel } from "./labeling";

vi.mock("wasp/server", () => ({ prisma: {}, HttpError: Error }));

const text =
  "3.11.2024. narucia san Maji radio R8 na shop.test za Božić 2025. Platija san 42 eura s dostavom jer sluša glazbu.";
const gift = {
  kind: "context",
  label: "Poklon",
  conceptKey: "family.gift",
  context: {
    state: "actual",
    evidence: "narucia san Maji radio R8 na shop.test za Božić 2025",
    when: "Božić 2025",
    reason: "sluša glazbu",
    entities: [
      { name: "Maja", role: "primateljica", mention: "Maji" },
      { name: "radio R8", role: "predmet" },
    ],
    relations: [{ subject: "ja", predicate: "naručio za", object: "Maja" }],
    keywords: ["Maju", "božićni", "gift", "Christmas"],
  },
  note: "Sluša glazbu",
  confidence: 0.98,
};
const purchase = {
  kind: "metric",
  label: "Radio",
  conceptKey: "finance.purchase",
  canonical: "Purchase",
  context: { state: "actual", evidence: "Platija san 42 eura s dostavom" },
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

  it("keeps context and roles for an unseen topic even if its label contains a known alias", async () => {
    const raw =
      "Sara je posudila kostim za nogomet Ivanu do petka jer nastupaju.";
    const context = {
      state: "actual",
      evidence: raw,
      when: "do petka",
      reason: "nastupaju",
      entities: [{ name: "Ivan", mention: "Ivanu", role: "posuđuje od Sare" }],
      relations: [{ subject: "Sara", predicate: "posudila", object: "kostim" }],
      keywords: ["rekvizit"],
    };
    mockModel([
      {
        kind: "context",
        label: "Kostim za nogomet",
        conceptKey: "social.costume_loan",
        confidence: 0.97,
        context,
      },
    ]);
    const result = await extractEntryFacts({ text: raw }, []);
    expect(result.facts).toMatchObject([
      { conceptKey: "social.costume_loan", domain: "social", context },
    ]);
    const fact = result.facts[0];
    const entry = {
      id: "new",
      kind: "NOTE",
      rawText: raw,
      rawMemoryFacts: [{ ...fact, status: "accepted", data: { fact } }],
    };
    const prisma = { event: { findMany: async () => [entry] } };
    const match = await searchMemoryEntries({
      prisma,
      userId: "test",
      body: { query: "Ivan rekvizit posudila" },
    });
    expect(match.entries).toMatchObject([{ facts: [{ context }] }]);
    expect(buildEmbeddingSearchText(entry)).toContain("rekvizit");
  });

  it.each([
    "planned",
    "hypothetical",
    "negated",
    "postponed",
    "cancelled",
    "uncertain",
  ])("never counts a %s statement as an actual metric", async (state) => {
    const raw = "Nogomet u petak?";
    const fetch = mockModel([
      {
        kind: "movement",
        label: "Nogomet",
        conceptKey: "movement.football",
        confidence: 0.97,
        amount: 1,
        durationMinutes: 90,
        context: { state, evidence: raw },
      },
    ]);
    const result = await extractEntryFacts({ text: raw }, []);
    expect(fetch).toHaveBeenCalledOnce();
    expect(result.facts).toMatchObject([
      { kind: "context", context: { state } },
    ]);
    expect(result.facts[0].amount).toBeUndefined();
    expect(result.facts[0].durationMinutes).toBeUndefined();
  });

  it.each(["limit", "target", "estimate", "offer"])(
    "keeps a %s in evidence without counting it as a payment",
    async (quantityRole) => {
      const raw = "Najviše 80 eura.";
      mockModel([
        {
          ...purchase,
          amount: 80,
          context: { state: "actual", quantityRole, evidence: raw },
        },
      ]);
      const result = await extractEntryFacts({ text: raw }, []);
      expect(result.facts[0]).toMatchObject({
        kind: "context",
        context: { quantityRole, evidence: raw },
      });
      expect(result.facts[0].amount).toBeUndefined();
    },
  );

  it("retains two distinct events with the same topic and amount and suppresses duplicates", async () => {
    const first = {
      ...purchase,
      context: { state: "actual", evidence: "Ujutro 42 eura", when: "Ujutro" },
    };
    const second = {
      ...purchase,
      context: {
        state: "actual",
        evidence: "Navečer 42 eura",
        when: "Navečer",
      },
    };
    mockModel([first, second, second]);
    const result = await extractEntryFacts(
      { text: "Ujutro 42 eura. Navečer 42 eura." },
      [],
    );
    expect(result.facts).toMatchObject([first, second]);
  });

  it("keeps ungrounded claims out of accepted facts and drops unsupported times and places", async () => {
    mockModel([
      {
        ...gift,
        context: {
          state: "actual",
          evidence: "nije u zapisu",
          where: "online",
          when: "2029",
        },
      },
    ]);
    const result = await extractEntryFacts({ text }, []);
    expect(result.facts[0].confidence).toBeLessThan(0.85);
    expect(result.facts[0].context?.when).toBeUndefined();
    expect(result.facts[0].context?.where).toBeUndefined();
  });

  it("does not map scalar amounts to health by default or retain prose in units", () => {
    const fact = normalizeMemoryFactLabel({
      label: "Trošak materijala",
      unit: "EUR",
      amount: 19,
      kind: "metric",
      confidence: 0.98,
    });
    expect(fact.domain).toBe("finance");
    expect(
      parseCreateRawEntryRequest({
        text,
        labels: [
          { ...purchase, unit: "EUR/item price, conceptKey: finance.purchase" },
        ],
      }).labels?.[0].unit,
    ).toBe("EUR");
  });

  it("accepts older flat labels without making a model request", async () => {
    const fetch = mockModel([]);
    const legacy = {
      ...gift,
      context: undefined,
      recipient: "Maja",
      occasion: "Božić",
      year: 2025,
      item: "radio R8",
    };
    const r = await extractEntryFacts(
      parseCreateRawEntryRequest({ ...body, labels: [legacy] }),
      [],
    );
    expect(r.facts).toMatchObject([legacy]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the model for missing or incomplete labels, without duplicating quantities", async () => {
    const fetch = mockModel([gift, purchase]);
    for (const input of [
      { ...body, labels: [] },
      { ...body, labelsComplete: false },
      { ...body, labels: [{ ...purchase, confidence: 0.3 }] },
    ]) {
      const r = await extractEntryFacts(parseCreateRawEntryRequest(input), []);
      expect(r.facts.filter((f) => f.amount != null)).toHaveLength(1);
    }
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("preserves compact measurements locally but checks a short contextual sentence", async () => {
    const fetch = mockModel([]);
    const r = await extractEntryFacts({ text: "89.5 kg" }, []);
    expect(r.facts[0].amount).toBe(89.5);
    expect(fetch).not.toHaveBeenCalled();
    await extractEntryFacts({ text: "Neću napraviti 10 sklekova." }, []);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("keeps an ambiguous sentence as a note during an outage", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const r = await extractEntryFacts({ text: "Ne igram nogomet." }, []);
    expect(r.facts).toMatchObject([{ conceptKey: "personal.note" }]);
    expect(r.unknowns).toEqual(["Ne igram nogomet."]);
  });

  it("rejects malformed context at the MCP boundary", async () => {
    const auth = {
      userId: "test",
      apiKeyId: "test",
      scopes: ["raw_entry:write"],
    };
    const rpc = await handleRpcRequest(auth, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "memoato_create_entry",
        arguments: {
          text,
          labels: [
            { ...gift, context: { state: "fictional", evidence: text } },
          ],
        },
      },
    });
    expect(rpc).toMatchObject({ error: { code: -32602 } });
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
