type Attempt = { d: number; st: number; app: number; fixed?: boolean };
export function inApplication(item: { app: number }, source: string) {
  return source === "" || String(item.app) === source;
}

// The same records drive the counters, shortcuts and history, including replays.
export function matchesState(r: Attempt, state: string) {
  if (!state) return true;
  return state === "pending" ? r.st === 1 && !r.fixed : String(r.st) === state;
}

export function windowSummary<T extends Attempt>(
  runs: T[],
  first: number,
  last: number,
  source: string,
  applicationCount: number,
) {
  const scope = runs.filter((r) => inApplication(r, source));
  const current = scope.filter((r) => r.d >= first && r.d <= last);
  const span = last - first + 1;
  const before = scope.filter((r) => r.d > last && r.d <= last + span);
  const success = current.filter((r) => r.st === 0).length;
  const rank = Array.from({ length: applicationCount }, (_, i) => {
    const items = current.filter((r) => r.app === i);
    return {
      app: i,
      count: items.length,
      pending: items.filter((r) => matchesState(r, "pending")).length,
    };
  })
    .filter((row) => row.count)
    .sort((a, b) => b.count - a.count || a.app - b.app);
  return {
    current,
    before,
    rank,
    span,
    pending: current.filter((r) => matchesState(r, "pending")),
    rate: current.length
      ? Math.round((success * 1000) / current.length) / 10
      : null,
  };
}

export function flowSummary<
  T extends { on: boolean; live?: unknown; draft?: unknown },
>(flows: T[]) {
  return {
    total: flows.length,
    on: flows.filter((f) => f.on).length,
    off: flows.filter((f) => !!f.live && !f.on).length,
    draft: flows.filter((f) => !!f.draft).length,
  };
}
