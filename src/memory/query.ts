import { contextTerms, factContext, isRealized } from "./factContext";

type PrismaLike = any;

const DEFAULT_TAKE = 20;
const MAX_SEARCH_TAKE = 50;
const MAX_SCAN = 2000;

function cleanText(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

function normalize(value: unknown): string {
  return cleanText(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function endOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

function rangeForPreset(raw: unknown): { from: Date; to: Date } | null {
  const preset = normalize(raw).replace(/-/g, "_");
  const now = new Date();
  const today = startOfLocalDay(now);
  const weekStartsOnMondayOffset = (today.getDay() + 6) % 7;
  const thisWeekStart = addDays(today, -weekStartsOnMondayOffset);
  const thisMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  if (preset === "today") return { from: today, to: endOfLocalDay(today) };
  if (preset === "yesterday") {
    const y = addDays(today, -1);
    return { from: y, to: endOfLocalDay(y) };
  }
  if (preset === "last_7_days")
    return { from: addDays(today, -6), to: endOfLocalDay(today) };
  if (preset === "last_30_days")
    return { from: addDays(today, -29), to: endOfLocalDay(today) };
  if (preset === "this_week")
    return { from: thisWeekStart, to: endOfLocalDay(today) };
  if (preset === "last_week") {
    const start = addDays(thisWeekStart, -7);
    return { from: start, to: endOfLocalDay(addDays(thisWeekStart, -1)) };
  }
  if (preset === "this_month")
    return { from: thisMonthStart, to: endOfLocalDay(today) };
  if (preset === "last_month") {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(
      today.getFullYear(),
      today.getMonth(),
      0,
      23,
      59,
      59,
      999,
    );
    return { from: start, to: end };
  }

  return null;
}

function parseRange(args: { from?: unknown; to?: unknown; period?: unknown }): {
  from?: Date;
  to?: Date;
} {
  const preset = rangeForPreset(args.period);
  const from = parseDate(args.from) ?? preset?.from;
  const to = parseDate(args.to) ?? preset?.to;
  return { from: from ?? undefined, to: to ?? undefined };
}

function clampTake(value: unknown, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_TAKE;
  return Math.max(1, Math.min(max, Math.floor(n)));
}

function factFromData(data: unknown): any | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const direct = (data as any).fact;
  if (direct && typeof direct === "object" && !Array.isArray(direct))
    return direct;
  return null;
}

function factsFromData(data: unknown): any[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const direct = factFromData(data);
  if (direct) return [direct];
  const facts = (data as any)?.memoatoMemory?.extraction?.facts;
  return Array.isArray(facts)
    ? facts.filter((f) => f && typeof f === "object")
    : [];
}

function memoryFactToResult(fact: any) {
  const detail = fact?.data?.fact;
  return {
    ...factContext(detail ?? {}),
    id: fact.id,
    kind: fact.kind,
    label: fact.label,
    canonical: fact.canonical,
    domain: fact.concept?.domain ?? detail?.domain ?? null,
    conceptKey: fact.concept?.key ?? detail?.conceptKey ?? null,
    amount: fact.amount,
    unit: fact.unit,
    durationMinutes: fact.durationMinutes,
    confidence: fact.confidence,
    origin: fact.origin,
    status: fact.status,
    note: typeof detail?.note === "string" ? detail.note : null,
    categoryCandidates: Array.isArray(detail?.categoryCandidates)
      ? detail.categoryCandidates
      : [],
    category: fact.category ?? null,
  };
}

export function acceptedMemoryFacts(event: any): any[] {
  if (!Array.isArray(event?.rawMemoryFacts)) return [];
  return event.rawMemoryFacts
    .filter((fact: any) => fact?.status === "accepted")
    .map(memoryFactToResult);
}

export function isDerivedMemoryEvent(event: any): boolean {
  return (
    typeof event?.data?.rawEntryId === "string" ||
    event?.data?.source === "memoato-memory"
  );
}

export function trustedFactsForEvent(event: any): any[] {
  if (event?.kind === "NOTE") return acceptedMemoryFacts(event);
  if (event?.kind === "SESSION" && !isDerivedMemoryEvent(event))
    return factsFromData(event.data);
  return [];
}

function tagsFromData(data: unknown): string[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const direct = (data as any).tags;
  const memoato = (data as any)?.memoatoMemory?.tags;
  const tags = Array.isArray(direct)
    ? direct
    : Array.isArray(memoato)
      ? memoato
      : [];
  return tags.filter((x): x is string => typeof x === "string");
}

function eventHaystack(event: any): string {
  const facts = trustedFactsForEvent(event);
  const factText = facts
    .map((f) =>
      [
        f.kind,
        f.domain,
        f.conceptKey,
        f.label,
        f.canonical,
        f.unit,
        f.note,
        ...contextTerms(f),
        ...(Array.isArray(f.categoryCandidates) ? f.categoryCandidates : []),
      ].join(" "),
    )
    .join(" ");
  return normalize(
    [
      event.rawText,
      event.source,
      event.kind,
      event.category?.title,
      event.category?.slug,
      event.category?.unit,
      tagsFromData(event.data).join(" "),
      factText,
    ].join(" "),
  );
}

function matchesQuery(event: any, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = eventHaystack(event);
  return terms.every((term) => haystack.includes(term));
}

function queryTerms(query: unknown): string[] {
  return normalize(query)
    .split(/\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function eventWhere(userId: string, args: { from?: Date; to?: Date }) {
  return {
    userId,
    ...(args.from || args.to
      ? {
          occurredAt: {
            ...(args.from ? { gte: args.from } : {}),
            ...(args.to ? { lte: args.to } : {}),
          },
        }
      : {}),
  };
}

function eventToResult(event: any) {
  const facts = trustedFactsForEvent(event);
  return {
    id: event.id,
    kind: event.kind,
    source: event.source,
    rawText: event.rawText,
    amount: event.amount,
    duration: event.duration,
    occurredAt: event.occurredAt,
    occurredOn: event.occurredOn,
    category: event.category
      ? {
          id: event.category.id,
          title: event.category.title,
          slug: event.category.slug,
          unit: event.category.unit,
        }
      : null,
    facts,
    tags: tagsFromData(event.data),
  };
}

function factsMatchingMetric(event: any, terms: string[]): any[] {
  return trustedFactsForEvent(event).filter((fact) => {
    if (!isRealized(fact)) return false;
    const haystack = normalize(
      [
        fact.kind,
        fact.domain,
        fact.conceptKey,
        fact.label,
        fact.canonical,
        fact.unit,
        fact.note,
        ...contextTerms(fact),
        ...(Array.isArray(fact.categoryCandidates)
          ? fact.categoryCandidates
          : []),
      ].join(" "),
    );
    return terms.every((term) => haystack.includes(term));
  });
}

function isSearchableMemoryEvent(event: any): boolean {
  return (
    event?.kind === "NOTE" ||
    (event?.kind === "SESSION" && !isDerivedMemoryEvent(event))
  );
}

const memoryEventInclude = {
  category: { select: { id: true, title: true, slug: true, unit: true } },
  rawMemoryFacts: {
    where: { status: "accepted" },
    select: {
      id: true,
      kind: true,
      label: true,
      canonical: true,
      concept: { select: { key: true, displayName: true, domain: true } },
      amount: true,
      unit: true,
      durationMinutes: true,
      confidence: true,
      origin: true,
      status: true,
      data: true,
      category: { select: { id: true, title: true, slug: true } },
    },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  },
};

export async function searchMemoryEntries(args: {
  prisma: PrismaLike;
  userId: string;
  body: unknown;
}) {
  const body =
    args.body && typeof args.body === "object" && !Array.isArray(args.body)
      ? (args.body as any)
      : {};
  const terms = queryTerms(body.query);
  const take = clampTake(body.take, MAX_SEARCH_TAKE);
  const range = parseRange({
    from: body.from,
    to: body.to,
    period: body.period,
  });

  const events = await args.prisma.event.findMany({
    where: eventWhere(args.userId, range),
    include: memoryEventInclude,
    orderBy: [{ occurredAt: "desc" }],
    take: MAX_SCAN,
  });

  const matches = events
    .filter(
      (event: any) =>
        isSearchableMemoryEvent(event) && matchesQuery(event, terms),
    )
    .slice(0, take);
  return {
    query: cleanText(body.query),
    from: range.from?.toISOString() ?? null,
    to: range.to?.toISOString() ?? null,
    count: matches.length,
    entries: matches.map(eventToResult),
  };
}

export async function summarizeMemoryMetric(args: {
  prisma: PrismaLike;
  userId: string;
  body: unknown;
}) {
  const body =
    args.body && typeof args.body === "object" && !Array.isArray(args.body)
      ? (args.body as any)
      : {};
  const metric = cleanText(body.metric ?? body.query);
  if (!metric) throw new Error("missing_metric");
  const terms = queryTerms(metric);
  const range = parseRange({
    from: body.from,
    to: body.to,
    period: body.period ?? "last_30_days",
  });

  const events = await args.prisma.event.findMany({
    where: eventWhere(args.userId, range),
    include: memoryEventInclude,
    orderBy: [{ occurredAt: "asc" }],
    take: MAX_SCAN,
  });

  const sessionMatches = events.filter(
    (event: any) =>
      event.kind === "SESSION" &&
      !isDerivedMemoryEvent(event) &&
      matchesQuery(event, terms),
  );
  const rawFactMatches = events.flatMap((event: any) => {
    if (event.kind !== "NOTE") return [];
    return factsMatchingMetric(event, terms).map((fact) => ({ event, fact }));
  });

  const sessionTotal = sessionMatches.reduce((sum: number, event: any) => {
    const n =
      typeof event.amount === "number" && Number.isFinite(event.amount)
        ? event.amount
        : 0;
    return sum + n;
  }, 0);
  const rawFactTotal = rawFactMatches.reduce((sum: number, item: any) => {
    const n =
      typeof item.fact.amount === "number" && Number.isFinite(item.fact.amount)
        ? item.fact.amount
        : 0;
    return sum + n;
  }, 0);
  const total = sessionTotal + rawFactTotal;
  const durationMinutes =
    sessionMatches.reduce((sum: number, event: any) => {
      const n =
        typeof event.duration === "number" && Number.isFinite(event.duration)
          ? event.duration
          : 0;
      return sum + n;
    }, 0) +
    rawFactMatches.reduce((sum: number, item: any) => {
      const n =
        typeof item.fact.durationMinutes === "number" &&
        Number.isFinite(item.fact.durationMinutes)
          ? item.fact.durationMinutes
          : 0;
      return sum + n;
    }, 0);

  const unitCounts = new Map<string, number>();
  for (const event of sessionMatches) {
    const fact = factFromData(event.data);
    const unit = cleanText(fact?.unit ?? event.category?.unit);
    if (!unit) continue;
    unitCounts.set(unit, (unitCounts.get(unit) ?? 0) + 1);
  }
  for (const item of rawFactMatches) {
    const unit = cleanText(item.fact.unit);
    if (!unit) continue;
    unitCounts.set(unit, (unitCounts.get(unit) ?? 0) + 1);
  }
  const unit =
    Array.from(unitCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    null;
  const matchedEntries = [
    ...sessionMatches.map(eventToResult),
    ...rawFactMatches.map(({ event, fact }: any) => ({
      ...eventToResult(event),
      amount:
        typeof fact.amount === "number" && Number.isFinite(fact.amount)
          ? fact.amount
          : null,
      duration:
        typeof fact.durationMinutes === "number" &&
        Number.isFinite(fact.durationMinutes)
          ? Math.round(fact.durationMinutes)
          : null,
      facts: [fact],
      matchedVia: "acceptedFact",
    })),
  ].sort(
    (a: any, b: any) =>
      new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime(),
  );

  return {
    metric,
    from: range.from?.toISOString() ?? null,
    to: range.to?.toISOString() ?? null,
    count: matchedEntries.length,
    total,
    unit,
    durationMinutes,
    firstOccurredAt: matchedEntries[0]?.occurredAt ?? null,
    lastOccurredAt:
      matchedEntries[matchedEntries.length - 1]?.occurredAt ?? null,
    entries: matchedEntries.slice(-20),
  };
}
