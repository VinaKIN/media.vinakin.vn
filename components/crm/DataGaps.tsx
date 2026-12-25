import { useMemo } from "react";
import {
  gaps,
  needs,
  toFill,
  type Need,
} from "../../modules/settings/logic/quality";
import { buyers } from "../../lib/crm/sales-model";
import type { Command } from "../../lib/crm/sales-store";
import { ensure } from "../../lib/crm/sales-calc";
import { Dialog, Field, read } from "./SalesUI";
import { useSales } from "./useSales";

// Where each gap is put right: the list with only those records, ready to edit.
export function needHref(m: ReturnType<typeof useSales>, need: Need) {
  if (need === "words")
    return m.leader
      ? m.href("crm-all", { tab: "Thiết lập", section: "quality", list: need })
      : undefined;
  if (need === "person") return m.href("crm-contacts", { need });
  return m.href("crm-customers", {
    need,
    // Who looks after a customer is given out, not typed.
    mode: ["phone", "tax", "city", "group"].includes(need) ? "Sửa nhanh" : "",
  });
}
export function useGaps() {
  const m = useSales();
  return useMemo(() => gaps(m.db, m.today), [m.db, m.today]);
}
export function MissingData({ only = toFill }: { only?: Need[] }) {
  const m = useSales(),
    found = useGaps(),
    left = only.filter((n) => found[n].length && needHref(m, n));
  if (!left.length) return null;
  return (
    <section
      className="panel sx sx-line sx-missing"
      aria-label="Dữ liệu cần bổ sung"
    >
      <b>Dữ liệu cần bổ sung</b>
      {left.map((n) => (
        <a key={n} className="sx-link" href={needHref(m, n)}>
          {needs[n]} · {found[n].length}
        </a>
      ))}
    </section>
  );
}

// One change to every customer ticked in the list.
export function BulkCustomers({ what }: { what: "tag" | "group" }) {
  const m = useSales(),
    rows = (m.params.ids || "")
      .split(",")
      .map((id) => m.db[id])
      .filter((r) => r?.kind === "customer" && r.active);
  const has = (r: (typeof rows)[number]) => r.tags ?? [];
  return (
    <Dialog
      title={
        (what === "tag" ? "Gắn thẻ" : "Đổi nhóm") +
        " · " +
        rows.length +
        " khách"
      }
      save="Áp dụng"
      onSave={(f) => {
        const word = read(f, "word"),
          drop = read(f, "way") === "Gỡ thẻ";
        ensure(word, what === "tag" ? "Chọn thẻ." : "Chọn nhóm.");
        const commands: Command[] =
          what === "group"
            ? rows
                .filter((r) => r.group !== word)
                .map((r) => ({
                  id: r.id,
                  action: "save",
                  data: { kind: "customer", group: word },
                }))
            : rows
                .filter((r) => has(r).includes(word) === drop)
                .map((r) => ({
                  id: r.id,
                  action: "mark",
                  data: {
                    tags: drop
                      ? has(r).filter((x) => x !== word)
                      : [...has(r), word],
                  },
                }));
        ensure(commands.length, "Các khách này đã đúng như vậy.");
        if (m.run(commands, "Đã đổi " + commands.length + " khách."))
          m.set({ op: "", ids: "" });
      }}
    >
      <p>
        {rows
          .map((r) => r.name)
          .slice(0, 8)
          .join(", ")}
        {rows.length > 8 ? " và " + (rows.length - 8) + " khách khác" : ""}.
      </p>
      <div className="sx-fields">
        <Field
          label={what === "tag" ? "Thẻ" : "Nhóm khách"}
          name="word"
          options={what === "tag" ? m.choices("tag") : buyers}
          required
        />
        {what === "tag" && (
          <Field
            label="Thao tác"
            name="way"
            options={["Gắn thêm", "Gỡ thẻ"]}
            value="Gắn thêm"
            required
          />
        )}
      </div>
    </Dialog>
  );
}
