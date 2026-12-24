import { useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Field, read, Timeline } from "../SalesUI";
import { QuickDialog, quickLabels, type QuickKind } from "./QuickActions";
import { idFor, type Row } from "../../../lib/crm/sales-model";
import { resolveCustomer, vi } from "../../../lib/crm/sales-calc";
import { titles } from "../../../lib/group/model";

export const activityTab = "Hoạt động",
  noteTab = "Ghi chú & tài liệu";

export function activitiesOf(m: ReturnType<typeof useSales>, row: Row) {
  return m
    .rows("activity")
    .filter((a) =>
      row.kind === "customer"
        ? resolveCustomer(m.db, a.customer ?? "") === row.id
        : row.kind === "lead"
          ? a.target === row.id
          : row.kind === "deal"
            ? a.deal === row.id
            : row.kind === "order"
              ? a.order === row.id
              : row.kind === "quote"
                ? !!row.deal && a.deal === row.deal
                : a.contact === row.id,
    )
    .sort((a, b) =>
      (b.date + (b.time ?? "")).localeCompare(a.date + (a.time ?? "")),
    );
}
export function notesOf(m: ReturnType<typeof useSales>, row: Row) {
  return m
    .rows("note")
    .filter((n) => resolveCustomer(m.db, n.target ?? "") === row.id)
    .sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) || b.date.localeCompare(a.date),
    );
}
export const recordCounts = (m: ReturnType<typeof useSales>, row: Row) => ({
  [activityTab]: activitiesOf(m, row).length,
  [noteTab]: notesOf(m, row).length,
});

import { OrderLinks } from "../relations/RelationUI";
export function Activities({ row }: { row: Row }) {
  const m = useSales(),
    list = activitiesOf(m, row),
    // A quote has no activities of its own: it shows those of its deal.
    deal = row.kind === "quote" ? m.db[row.deal ?? ""] : undefined,
    [quick, act] = useState<QuickKind>();
  return (
    <>
      {row.kind === "deal" && <OrderLinks row={row} />}
      {deal && (
        <div className="sx-line">
          {quickLabels
            .filter(([kind]) => kind !== "message")
            .map(([kind, label]) => (
              <button key={kind} type="button" onClick={() => act(kind)}>
                {label}
              </button>
            ))}
        </div>
      )}
      {row.kind === "quote" && !deal && m.db[row.customer ?? ""] && (
        <div className="sx-line">
          <a
            className="sx-link"
            href={m.href("crm-customers", {
              view: row.customer!,
              section: activityTab,
            })}
          >
            Mở hoạt động của khách hàng
          </a>
        </div>
      )}
      {quick && (
        <QuickDialog row={row} kind={quick} close={() => act(undefined)} />
      )}
      {!list.length && (
        <p>
          {row.kind !== "quote"
            ? "Chưa có hoạt động. Dùng Cuộc gọi, Nhiệm vụ hoặc Lịch hẹn ở trên."
            : deal
              ? "Cơ hội " + deal.id + " của báo giá này chưa có hoạt động."
              : "Báo giá chưa gắn cơ hội nên không có hoạt động riêng. Ghi hoạt động ở hồ sơ khách hàng."}
        </p>
      )}
      {list.map((a) => (
        <a
          key={a.id}
          className="sx-event"
          href={m.href("crm-activities", { view: a.id })}
        >
          <b>
            {a.group} · {a.name}
          </b>
          <small>
            {vi(a.date)} {a.time} · {a.rep} · {a.status}
            {a.progress ? " · " + a.progress + "%" : ""}
            {a.result ? " · " + a.result : ""}
          </small>
        </a>
      ))}
    </>
  );
}

// A web address opens in a new tab; anything else is a code in Kho media.
export const webLink = (text = "") => {
  try {
    const url = new URL(text.trim());
    return ["https:", "http:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
};

export function Notes({ row }: { row: Row }) {
  const m = useSales(),
    list = notesOf(m, row);
  const [form, open] = useState<{ note?: Row; doc: boolean }>(),
    [past, look] = useState("");
  return (
    <>
      <div className="sx-line">
        <button type="button" onClick={() => open({ doc: false })}>
          Thêm ghi chú
        </button>
        <button type="button" onClick={() => open({ doc: true })}>
          Thêm tài liệu
        </button>
      </div>
      {!list.length && (
        <p>
          Chưa có ghi chú hay tài liệu. Tài liệu chỉ lưu tên và liên kết, tệp
          nằm ở Kho media.
        </p>
      )}
      {list.map((n) => (
        <div key={n.id} className="sx-event">
          <b>
            {n.pinned ? "Đã ghim · " : ""}
            {n.note}
          </b>
          <small>
            {n.group === "Tài liệu" &&
              [n.docType, n.docVersion && "bản " + n.docVersion]
                .filter(Boolean)
                .map((x) => x + " · ")
                .join("")}
            {titles[n.creator ?? "sale"]} · {vi(n.date)}
          </small>
          {n.link &&
            (webLink(n.link) ? (
              <a
                className="sx-link"
                href={webLink(n.link)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Mở liên kết {n.link}
              </a>
            ) : (
              <a className="sx-link" href={m.href("crm-media")}>
                Mở Kho media · {n.link}
              </a>
            ))}
          <div className="sx-line">
            <button
              type="button"
              onClick={() => m.run({ id: n.id, action: "pin" }, "Đã cập nhật.")}
            >
              {n.pinned ? "Bỏ ghim" : "Ghim"}
            </button>
            {(m.leader || n.creator === m.role) && (
              <button
                type="button"
                onClick={() => open({ note: n, doc: n.group === "Tài liệu" })}
              >
                Sửa
              </button>
            )}
            {m.historyFor(n.id).length > 0 && (
              <button
                type="button"
                aria-expanded={past === n.id}
                onClick={() => look(past === n.id ? "" : n.id)}
              >
                Lịch sử sửa
              </button>
            )}
          </div>
          {past === n.id && <Timeline id={n.id} />}
        </div>
      ))}
      {form && <NoteForm row={row} {...form} close={() => open(undefined)} />}
    </>
  );
}

export function NoteForm({
  row,
  note,
  doc,
  close,
}: {
  row: Row;
  note?: Row;
  doc: boolean;
  close: () => void;
}) {
  const m = useSales();
  // The sale role cannot see every code, so continue from the highest visible
  // one and skip any that is taken.
  const nextId = () => m.next("note") || idFor("GC-", 1);
  return (
    <Dialog
      title={
        (note ? "Sửa " : "Thêm ") +
        (doc ? "tài liệu" : "ghi chú") +
        " · " +
        row.id
      }
      onClose={close}
      onSave={(f) => {
        const data: Partial<Row> = {
          kind: "note",
          target: note?.target ?? row.id,
          note: read(f, "note"),
        };
        if (doc)
          Object.assign(data, {
            group: "Tài liệu",
            docType: read(f, "docType"),
            docVersion: read(f, "docVersion"),
            link: read(f, "link"),
          });
        if (m.run({ id: note?.id ?? nextId(), action: "save", data })) close();
      }}
    >
      <Field
        name="note"
        type={doc ? "text" : "textarea"}
        label={doc ? "Tên tài liệu" : "Nội dung"}
        value={note?.note}
        required
      />
      {doc && (
        <>
          <Field
            name="docType"
            label="Loại"
            value={note?.docType}
            options={[
              "Bản vẽ",
              "Hợp đồng",
              "Báo giá",
              "Ảnh công trình",
              "Khác",
            ]}
          />
          <Field name="docVersion" label="Phiên bản" value={note?.docVersion} />
          <Field
            name="link"
            label="Mã hoặc liên kết trong Kho media"
            value={note?.link}
          />
          <a className="sx-link" href={m.href("crm-media")}>
            Mở Kho media
          </a>
        </>
      )}
    </Dialog>
  );
}
