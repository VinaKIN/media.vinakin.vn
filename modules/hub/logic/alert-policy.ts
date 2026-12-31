import type { DB, Row } from "../../../lib/crm/sales-model";
import { answerDue, answerText, callsOff, noContact } from "../../../lib/crm/web-view";
import { demoNow } from "../../../lib/group/demo";

type Alert = { row: Row; kind: string; title: string; urgent: boolean };

// HOME nhóm theo nghiệp vụ. Chốt ngày tách riêng các phản hồi quá hạn.
export function actionable(db: DB, alerts: Alert[], splitLate = false): Alert[] {
  return alerts.flatMap((a) => {
    const row = a.row;
    if (row.kind === "activity" && callsOff(db, row)) return [];
    if (row.kind !== "lead") return [a];
    if (noContact(row) || !row.active || row.web?.responded) return [];
    if (!row.web) return [a];
    const due = answerDue(db, row, demoNow);
    if (due === undefined) return [];
    return [{
      ...a,
      title: (row.rep ? "" : "Chưa phân công · ") +
        (row.source || row.web.source) + " · " + answerText(db, row, demoNow),
      kind: splitLate && due < 0 ? "Quá hạn phản hồi" : a.kind,
      urgent: due < 0 || !row.rep,
    }];
  });
}
