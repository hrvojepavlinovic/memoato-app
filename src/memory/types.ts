export type MemoryFactKind =
  | "movement"
  | "metric"
  | "energy"
  | "context"
  | "note";

export const eventStates = [
  "actual",
  "planned",
  "hypothetical",
  "negated",
  "cancelled",
  "postponed",
  "uncertain",
] as const;

export const quantityRoles = [
  "observed",
  "limit",
  "target",
  "estimate",
  "offer",
  "none",
] as const;

export type EventContext = {
  quantityRole?: (typeof quantityRoles)[number];
  state: (typeof eventStates)[number];
  evidence: string;
  entities?: { name: string; role: string; mention?: string }[];
  relations?: { subject: string; predicate: string; object: string }[];
  when?: string;
  where?: string;
  reason?: string;
  outcome?: string;
  alternatives?: string[];
  keywords?: string[];
};

export type MemoryFact = {
  context?: EventContext;
  kind: MemoryFactKind;
  label: string;
  domain?:
    | "movement"
    | "health"
    | "family"
    | "work"
    | "finance"
    | "social"
    | "personal";
  conceptKey?: string;
  categoryId?: string;
  canonical?: string;
  categoryCandidates?: string[];
  amount?: number;
  unit?: string;
  durationMinutes?: number;
  sets?: number;
  reps?: number;
  setValues?: number[];
  setIndex?: number;
  setCount?: number;
  confidence: number;
  note?: string;
  recipient?: string;
  occasion?: string;
  year?: number;
  item?: string;
  origin?: "deterministic" | "openrouter" | "client" | "catalog" | "human";
};

export type MemoryExtraction = {
  parser: "deterministic" | "openrouter" | "client" | "hybrid";
  parserVersion: string;
  facts: MemoryFact[];
  unknowns: string[];
  provider?: "openrouter";
  model?: string;
  latencyMs?: number;
};

export type CreateRawEntryRequest = {
  text: string;
  occurredAt?: string;
  source?: string;
  tags?: string[];
  labels?: MemoryFact[];
  labelsComplete?: boolean;
};

export type CategoryLite = {
  id: string;
  title: string;
  slug: string | null;
  unit: string | null;
};
