import { useState } from "react";
import { Download } from "lucide-react";
import { parseText } from "../../../shared/data/logic/sheet";
import { download } from "../../teamspace/Forms";
import type { Cycle, Compared } from "./model";
import { money, type Desk } from "./ledger";
import { compare, comparisonSheet, parseComparison } from "./comparison";
import { Form, Field } from "./Forms";
import { Upload } from "./Upload";

export function Compare({
  ctx,
  c,
  close,
}: {
  ctx: Desk;
  c: Cycle;
  close: () => void;
}) {
  const saved = c.reviews ?? [],
    finance = ctx.role === "finance";
  const [chosen, pick] = useState(saved.length ? 0 : -1),
    [file, set] = useState<string[][]>([]),
    [paste, change] = useState(""),
    [source, label] = useState(""),
    [notes, write] = useState<Record<string, string>>({});
  const active = saved[chosen],
    draft = !active;
  let lines: Compared[] = [],
    error = "";
  if (active) lines = active.lines;
  else if (file.length || paste.trim())
    try {
      lines = parseComparison(paste.trim() ? parseText(paste) : file, c);
    } catch (e) {
      error = (e as Error).message;
    }
  const diffs = lines.length ? compare(c, lines) : [];
  const note = (key: string) =>
    active?.notes.find((n) => n.key === key)?.text ?? notes[key] ?? "";
  const pending = diffs.filter((d) => note(d.key).trim().length < 4).length;
  function replace(rows: string[][]) {
    set(rows);
    change("");
    write({});
  }
  function exportData() {
    const out = [
      [
        "Tháng",
        "Kỳ",
        "Nguồn",
        "Mã",
        "Họ tên",
        "Khoản",
        "VinaKIN",
        "Đối chiếu",
        "Chênh lệch",
        "Giải trình",
      ],
      ...(diffs.length
        ? diffs.map((d) =>
            [
              c.month,
              c.seq,
              active?.source ?? source,
              d.id,
              d.name,
              d.field,
              d.actual,
              d.expected,
              d.delta,
              note(d.key),
            ].map(String),
          )
        : lines.map((x) => [
            c.month,
            String(c.seq),
            active?.source ?? source,
            x.id,
            c.staff.find((e) => e.id === x.id)?.name ?? "",
            "Khớp đủ 6 khoản",
            String(x.net),
            String(x.net),
            "0",
            "",
          ])),
    ];
    download("Doi-chieu-" + c.month, out);
  }
  return (
    <Form
      title="Đối chiếu MISA"
      close={close}
      wide
      label={draft ? "Lưu đối chiếu" : "Đóng"}
      disabled={
        draft && (!finance || !lines.length || !source.trim() || !!pending)
      }
      save={async () =>
        active
          ? true
          : ctx.send({
              op: "compare",
              period: c.id,
              source,
              lines,
              notes: diffs.map((d) => ({ key: d.key, text: note(d.key) })),
            })
      }
    >
      <p>
        <b>
          {c.name} · {c.staff.length} người
        </b>{" "}
        · So sánh thu nhập, bảo hiểm, thuế, tổng trừ, tạm ứng và thực lĩnh theo
        từng mã nhân viên.
      </p>
      <div className="rk-tools">
        {saved.map((r, i) => (
          <button
            key={r.revision}
            aria-pressed={chosen === i}
            onClick={() => pick(i)}
          >
            #{r.revision} · {r.source}
          </button>
        ))}
        {finance && saved.length > 0 && (
          <button onClick={() => pick(-1)}>Đối chiếu mới</button>
        )}
      </div>
      {active ? (
        <p>
          Kế toán · {new Date(active.at).toLocaleString("vi-VN")} · Đã lưu, chỉ
          đọc
        </p>
      ) : (
        <>
          <div className="rk-tools">
            <button
              onClick={() =>
                download("Mau-doi-chieu-" + c.month, comparisonSheet(c, true))
              }
            >
              <Download />
              Mẫu trống
            </button>
            <button
              onClick={() => {
                const sample = comparisonSheet(c);
                sample[1][9] = String(Number(sample[1][9]) + 1);
                label("Thử lệch một đồng");
                replace(sample);
              }}
            >
              Thử lệch 1 đồng
            </button>
          </div>
          <p>
            Chỉ dùng số liệu giả định trong phòng thử. Mẫu trống điền sẵn tháng,
            kỳ và nhân viên. Nhập số nguyên đồng, giữ tên cột.
          </p>
          <div className="rk-grid">
            <Field
              name="Tên nguồn đối chiếu"
              value={source}
              hint="Ví dụ · Bảng chạy song song tháng 12"
              on={label}
            />
            <Upload onRows={replace} />
          </div>
          <details>
            <summary>Dán dữ liệu kèm tiêu đề</summary>
            <textarea
              aria-label="Dán bảng đối chiếu"
              rows={4}
              value={paste}
              onChange={(e) => {
                set([]);
                change(e.target.value);
                write({});
              }}
            />
          </details>
          {error && <p role="alert">{error}</p>}
        </>
      )}
      {lines.length > 0 && (
        <>
          <p className="rk-note">
            {lines.length} người ·{" "}
            {diffs.length
              ? diffs.length + " khoản lệch · " + pending + " chưa giải trình"
              : "Khớp từng đồng"}
          </p>
          {diffs.map((d) => (
            <article className="rk-card" key={d.key}>
              <h3>
                {d.id} · {d.name} · {d.field}
              </h3>
              <p>
                VinaKIN {money(d.actual)} đ · Đối chiếu {money(d.expected)} đ ·
                Lệch{" "}
                <b>
                  {d.delta > 0 ? "+" : ""}
                  {money(d.delta)} đ
                </b>
              </p>
              {active ? (
                <p>{note(d.key)}</p>
              ) : (
                <label className="rk-field">
                  Giải trình · tối thiểu 4 ký tự
                  <textarea
                    value={note(d.key)}
                    maxLength={500}
                    onChange={(e) =>
                      write({ ...notes, [d.key]: e.target.value })
                    }
                  />
                </label>
              )}
            </article>
          ))}
          {finance && (
            <button
              onClick={async () => {
                if (await ctx.send({ op: "export", period: c.id }))
                  exportData();
              }}
            >
              Xuất biên bản Excel
            </button>
          )}
        </>
      )}
    </Form>
  );
}
