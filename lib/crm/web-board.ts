// The numbers of the "Web & Đại lý" block on the workspace.
import { list, type DB } from "./sales-model";
import { localDay, sum } from "./sales-calc";
import { answerDue, stageLabel } from "./web-view";
import { bookOf, dealersOf, dealerView } from "./dealers";
import { stages } from "../web/rules";
import { sources } from "../web/contract";

export function webBoard(
  db: DB,
  today: string,
  now: string,
  book = bookOf(db),
) {
  const leads = list(db, "lead").filter((r) => r.web && r.active),
    dossiers = list(db, "dossier"),
    running = dossiers.filter(
      (d) => !["done", "failed", ""].includes(d.dossier!.stage),
    );
  return {
    fresh: leads.filter((r) => localDay(r.web!.received) === today).length,
    late: leads.filter((r) => (answerDue(db, r, now) ?? 0) < 0).length,
    pending: sum(dossiers, (d) => d.dossier!.pending),
    // An estimate only: never part of sales or of the pipeline forecast.
    value: sum(running, (d) => d.dossier!.value ?? 0),
    running: running.length,
    losing: dealersOf(db).filter((r) => dealerView(db, r, today, book).losing)
      .length,
    // Newest of what this role can see: a Sale has no list of events.
    last: [
      ...leads.map((r) => r.web!.received),
      ...dossiers.map((d) => d.dossier!.updated),
      ...list(db, "event").map((e) => e.event!.received),
    ]
      .sort()
      .at(-1),
    bySource: sources.map((source) => ({
      source,
      stages: [...stages.map((s) => s.id as string), ""].map((id) => ({
        id,
        label: stageLabel(id),
        count: dossiers.filter(
          (d) => d.dossier!.source === source && d.dossier!.stage === id,
        ).length,
      })),
    })),
  };
}
