import type { MemoryFact } from "./types";

// Shared by the remote MCP contract and the server-side model.
export const contextProperties = {
  recipient: {
    type: "string",
    maxLength: 100,
    description:
      "Who the gift is for. Use the base form of a name only when clear.",
  },
  occasion: {
    type: "string",
    maxLength: 100,
    description: "Occasion in the user's language, without the year.",
  },
  year: {
    type: "integer",
    minimum: 1000,
    maximum: 9999,
    description: "Explicit occasion year, independent of the purchase date.",
  },
  item: {
    type: "string",
    maxLength: 200,
    description: "Actual item, including model if stated.",
  },
};

export const contextGuide = [
  "Separate what happened from why, for whom and for which occasion. Preserve explicit details in the original language. Keep reasons and alternatives in note.",
  "For an item bought as a gift, include a context fact with conceptKey family.gift, recipient, occasion, year and item when known. A purchase for a named person for a holiday counts even without the word gift. Do not infer kinship, delivery or a completed purchase from a plan, budget or rejected option.",
  "Record an actual purchase separately as finance.purchase with the price once (kind metric, numeric amount and currency code such as EUR). Never put prose or metadata in unit. Omit unknown fields.",
].join(" ");

function text(value: unknown, limit: number) {
  return typeof value === "string"
    ? value.trim().slice(0, limit) || undefined
    : undefined;
}

export function factContext(raw: Record<string, unknown>) {
  const { year } = raw;
  return {
    recipient: text(raw.recipient, contextProperties.recipient.maxLength),
    occasion: text(raw.occasion, contextProperties.occasion.maxLength),
    item: text(raw.item, contextProperties.item.maxLength),
    year:
      typeof year === "number" &&
      Number.isInteger(year) &&
      year >= 1000 &&
      year <= 9999
        ? year
        : undefined,
  };
}

export function cleanUnit(value: unknown) {
  if (typeof value !== "string") return undefined;
  const unit = value.trim();
  const currency = /^(EUR|USD|GBP|CAD|AUD|CHF|JPY|INR|€)(?=$|[\s/,])/i.exec(
    unit,
  )?.[1];
  if (
    currency &&
    (unit.length > 32 || /[,;:]|^€$/.test(unit) || unit.length === 3)
  )
    return currency === "€" ? "EUR" : currency.toUpperCase();
  if (unit.length > 32 || /[,;:]|\b(?:conceptKey|domain)\b/i.test(unit))
    return undefined;
  return unit || undefined;
}

export function contextTerms(fact: Partial<MemoryFact> | undefined) {
  if (!fact) return [];
  const terms = [fact.recipient, fact.occasion, fact.year, fact.item];
  if (fact.conceptKey === "family.gift") {
    // Match common Croatian declensions only as search terms.
    if (fact.recipient && /^[A-ZČĆĐŠŽ][a-zčćđšž]+[aiu]$/.test(fact.recipient)) {
      const stem = fact.recipient.slice(0, -1);
      terms.push(stem + "a", stem + "i", stem + "u");
    }
    terms.push("gift poklon");
    if (/^(božić|bozic|christmas)$/i.test(fact.occasion ?? ""))
      terms.push("božićni božić christmas");
  }
  return terms;
}

// A narrow fallback for an explicit order when the model missed the occasion.
// Keep the original inflection. Do not guess a person's identity from a suffix.
export function explicitGift(text: string): MemoryFact | undefined {
  const sentence = text
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(?:\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\.?\s+)?/, "")
    .replace(/^[A-Z]/, (c) => c.toLowerCase());
  const match =
    /^(?:kupio|kupila|kupia|kupija|naručio|naručila|naručija|naručia|narucio|narucila|narucija|narucia) (?:sam|san) (\p{Lu}\p{Ll}{1,39}) (.{1,190}?) za (Božić|Bozic|rođendan|rodendan|Uskrs)(?:\s+(\d{4}))?(?=[.,!]|$)/u.exec(
      sentence,
    );
  if (!match) return;
  const [, recipient, item, occasion, year] = match;
  if (
    !/[iu]$/.test(recipient) ||
    /\b(?:i|ili|za|ali|ipak|mozda|možda|pa|nije|nisam|nisan|nego)\b|[!?;]/iu.test(
      item,
    )
  )
    return;
  return {
    kind: "context",
    label: "Poklon",
    conceptKey: "family.gift",
    recipient,
    occasion,
    year: year ? Number(year) : undefined,
    item: item.split(/\s+(?:na|u|preko)\s+/i)[0],
    confidence: 0.9,
    origin: "deterministic",
  };
}

// Only a directly stated payment, never a budget or the price of an alternative.
export function explicitPayment(text: string): MemoryFact | undefined {
  const payments = Array.from(
    text.matchAll(
      /(?:^|[.!]\s+)plati(?:o|la|ja|a) (?:sam|san) (\d+(?:[.,]\d{1,2})?)\s*(?:eur(?:a|o)?|€)(?=\s|[.!]|$)/gi,
    ),
  );
  if (payments.length !== 1) return;
  return {
    kind: "metric",
    conceptKey: "finance.purchase",
    label: "Purchase",
    amount: Number(payments[0][1].replace(",", ".")),
    unit: "EUR",
    confidence: 0.95,
    origin: "deterministic",
  };
}
