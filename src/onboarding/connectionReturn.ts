// An opaque, expiring request reference. It can only open the consent screen.
// Use shared storage because verification links can open in another tab.
const key = "memoato:mcp-request";
const valid = /^[0-9a-f-]{36}$/;
let current: { id: string; until: number } | null = null;

export function rememberConnection(id: string) {
  if (!valid.test(id)) return;
  current = { id, until: Date.now() + 10 * 60_000 };
  try {
    localStorage.setItem(key, JSON.stringify(current));
  } catch {
    /* same-tab fallback */
  }
}

export function forgetConnection(id: string) {
  if (current?.id === id) current = null;
  try {
    if (JSON.parse(localStorage.getItem(key) || "null")?.id === id)
      localStorage.removeItem(key);
  } catch {
    /* storage disabled */
  }
}

export function pendingConnection(): string | null {
  let request = current;
  try {
    request = JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    /* same-tab fallback */
  }
  return request && valid.test(request.id) && request.until > Date.now()
    ? request.id
    : null;
}
