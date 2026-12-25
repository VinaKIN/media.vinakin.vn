import { useState } from "react";
import { useSales } from "../useSales";
import {
  Dialog,
  Facts,
  Field,
  Grid,
  Missing,
  read,
  Timeline,
  type Column,
  type KPI,
} from "../SalesUI";
import { CustomerListTabs } from "../after/Leads";
import { MiniTable, Status } from "../record/CustomerTabs";
import { connectTab } from "./names";
import { clock } from "./LeadWeb";
import type { Kind, Row } from "../../../lib/crm/sales-model";
import { ensure, num, vi } from "../../../lib/crm/sales-calc";
import { reps } from "../../../lib/crm/presentation";
import { Check } from "../../../shared/ui/form";
import { dealerTab } from "../../../lib/crm/dealers";
import {
  codeNames,
  dueErase,
  eventNames,
  intakeOf,
  sourceNames,
  stageLabel,
} from "../../../lib/crm/web-view";
import { sampleEvent, samples } from "../../../lib/crm/simulate";
import { sources, type Source } from "../../../lib/web/contract";

const results = ["Đã nhận", "Trùng", "Đến muộn", "Chờ đối chiếu", "Lỗi"];
const subjectTab: Partial<Record<Kind, string>> = {
  dossier: dealerTab,
  request: dealerTab,
};
const canReplay = (r: Row) =>
  ["Lỗi", "Chờ đối chiếu"].includes(r.event!.result) && !!r.event!.body;

export function Connect() {
  const m = useSales(),
    p = m.params,
    rows = m
      .rows("event")
      .sort((a, b) => b.event!.received.localeCompare(a.event!.received)),
    r = m.db[p.view],
    [setting, set] = useState(false);
  const from: Column = ["Nguồn", (x) => sourceNames[x.event!.source]],
    type: Column = [
      "Loại sự kiện",
      (x) => eventNames[x.event!.type] ?? "Không đọc được",
    ],
    result: Column = ["Kết quả", (x) => x.event!.result];
  const count = (label: string): KPI => [
    label,
    rows.filter((x) => x.event!.result === label).length,
    (x) => x.event!.result === label,
  ];
  const subject = (x: Row) => {
    const t = m.db[x.target ?? ""];
    return t ? t.id + " · " + t.name : "—";
  };
  return (
    <>
      <Grid
        title="Sự kiện từ web"
        rows={rows}
        cols={[
          ["Mã", (x) => x.id],
          from,
          type,
          [
            "Nhận lúc",
            (x) => x.event!.received,
            (x) => clock(x.event!.received),
          ],
          result,
          ["Ghi chú", (x) => codeNames[x.event!.code] ?? "—"],
          ["Hồ sơ", subject],
        ]}
        filters={[from, type, result]}
        metrics={[
          count("Đã nhận"),
          [
            "Trùng và đến muộn",
            rows.filter((x) => ["Trùng", "Đến muộn"].includes(x.event!.result))
              .length,
            (x) => ["Trùng", "Đến muộn"].includes(x.event!.result),
          ],
          count("Chờ đối chiếu"),
          count("Lỗi"),
        ]}
        before={
          <>
            <CustomerListTabs current={connectTab} />
            <Channels rows={rows} />
            <EraseQueue />
          </>
        }
        tools={
          <button type="button" onClick={() => set(true)}>
            Quy tắc nhận khách
          </button>
        }
      />
      {setting ? (
        <IntakeForm close={() => set(false)} />
      ) : r?.kind === "event" ? (
        <EventDetail row={r} subject={subject(r)} />
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}

function Channels({ rows }: { rows: Row[] }) {
  const m = useSales(),
    [source, pick] = useState<Source>("gertio");
  return (
    <section className="panel sx sx-stack" aria-label="Kênh nhận dữ liệu">
      <div className="section-title">
        <h2>Kênh nhận dữ liệu</h2>
        <b className="gold">Mô phỏng, chưa nối gertio.com và romadio.com</b>
      </div>
      <MiniTable
        title="Số sự kiện theo nguồn"
        head={[
          "Nguồn",
          "Trạng thái",
          ...results.map((x) => "#" + x),
          "Nhận gần nhất",
        ]}
        rows={sources.map((s) => {
          const mine = rows.filter((x) => x.event!.source === s);
          return {
            key: s,
            cells: [
              sourceNames[s],
              "Chưa nối",
              ...results.map((x) =>
                num(mine.filter((e) => e.event!.result === x).length),
              ),
              mine[0] ? clock(mine[0].event!.received) : "—",
            ],
          };
        })}
        empty=""
      />
      <div className="sx-line">
        <label>
          Giả lập web gửi về{" "}
          <select
            value={source}
            onChange={(e) => pick(e.target.value as Source)}
          >
            {sources.map((s) => (
              <option key={s} value={s}>
                {sourceNames[s]}
              </option>
            ))}
          </select>
        </label>
        {samples.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              try {
                m.run(
                  {
                    id: m.next("event"),
                    action: "save",
                    data: sampleEvent(m.db, source, name, m.now),
                  },
                  "Đã mô phỏng: " + name + " từ " + sourceNames[source] + ".",
                );
              } catch (e) {
                m.warn(e instanceof Error ? e.message : "Không mô phỏng được.");
              }
            }}
          >
            {name}
          </button>
        ))}
      </div>
    </section>
  );
}

function EventDetail({ row: r, subject }: { row: Row; subject: string }) {
  const m = useSales(),
    e = r.event!,
    target = m.db[r.target ?? ""];
  return (
    <Dialog
      side
      title={"Sự kiện " + r.id}
      bar={
        canReplay(r) && (
          <button
            type="button"
            className="customer-button primary"
            onClick={() =>
              m.run({ id: r.id, action: "replay" }, "Đã xử lý lại " + r.id)
            }
          >
            Xử lý lại
          </button>
        )
      }
    >
      <Facts
        items={[
          ["Kết quả", <Status key="s" value={e.result} />],
          ["Ghi chú", codeNames[e.code]],
          ["Nguồn", sourceNames[e.source]],
          ["Loại", eventNames[e.type] ?? "Không đọc được"],
          ["Mã sự kiện", e.uuid],
          ["Xảy ra lúc", clock(e.occurred)],
          ["Nhận lúc", clock(e.received)],
          [
            "Hồ sơ",
            target && (
              <a
                key="t"
                href={m.href("crm-customers", {
                  tab: subjectTab[target.kind] ?? "",
                  view: target.id,
                })}
              >
                {subject}
              </a>
            ),
          ],
        ]}
      />
      {e.code === "unknown_dealer" || e.code === "unknown_stage" ? (
        <p>Mở hồ sơ để gắn đại lý hoặc xếp giai đoạn. Sự kiện tự hết chờ.</p>
      ) : e.code === "invalid_event" ? (
        <p>CRM không giữ nội dung sai. Web phải sửa và gửi sự kiện mới.</p>
      ) : null}
      <Timeline id={r.id} />
    </Dialog>
  );
}

function EraseQueue() {
  const m = useSales(),
    rows = dueErase(m.db, m.today);
  if (!rows.length) return null;
  return (
    <section className="panel sx sx-stack" aria-label="Chờ xóa dữ liệu">
      <h2>Chờ xóa dữ liệu cá nhân</h2>
      <MiniTable
        title="Khách chờ xóa dữ liệu"
        head={["Khách", "Lý do", "Hạn xử lý"]}
        rows={rows.map((r) => ({
          key: r.id,
          cells: [
            <a
              key="a"
              href={m.href("crm-customers", {
                view: r.id,
                section: "Sự đồng ý",
              })}
            >
              {r.id} · {r.name}
            </a>,
            r.erase
              ? "Khách yêu cầu"
              : "Quá " + intakeOf(m.db).leadMonths + " tháng không liên hệ",
            r.erase ? vi(r.erase.due) : "—",
          ],
        }))}
        empty=""
      />
    </section>
  );
}

const hhmm = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
const minutes = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
};
const weekdays = [
  "Chủ nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
];
export function IntakeForm({ close }: { close: () => void }) {
  const m = useSales(),
    now = intakeOf(m.db),
    known = Object.entries(now.stages).flatMap(([source, map]) =>
      Object.entries(map).map(([raw, id]) => ({ source, raw, id })),
    );
  return (
    <Dialog
      title="Quy tắc nhận khách"
      onClose={close}
      onSave={(f) => {
        const days = weekdays.flatMap((_, i) => (f.get("day" + i) ? [i] : []));
        ensure(days.length, "Chọn ít nhất một ngày làm việc.");
        if (
          m.run(
            {
              id: "settings",
              action: "save",
              data: {
                intake: {
                  ...now,
                  minutes: Number(read(f, "minutes")),
                  start: minutes(read(f, "start")),
                  end: minutes(read(f, "end")),
                  days,
                  areas: Object.fromEntries(
                    reps.map((name, i) => [
                      name,
                      read(f, "area" + i)
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean),
                    ]),
                  ),
                  manual: f.has("manual"),
                  leadMonths: Number(read(f, "leadMonths")),
                  eraseDays: Number(read(f, "eraseDays")),
                },
              },
            },
            "Đã lưu quy tắc nhận khách.",
          )
        )
          close();
      }}
    >
      <h3>Phản hồi lần đầu</h3>
      <div className="sx-fields">
        <Field
          name="minutes"
          type="number"
          label="Trong vòng (phút)"
          min={1}
          max={2880}
          step={1}
          value={now.minutes}
          required
        />
        <Field
          name="start"
          type="time"
          label="Giờ bắt đầu"
          value={hhmm(now.start)}
          required
        />
        <Field
          name="end"
          type="time"
          label="Giờ kết thúc"
          value={hhmm(now.end)}
          required
        />
      </div>
      <fieldset className="sx-line">
        <legend>Ngày làm việc</legend>
        {[1, 2, 3, 4, 5, 6, 0].map((i) => (
          <label key={i}>
            <input
              type="checkbox"
              name={"day" + i}
              defaultChecked={now.days.includes(i)}
            />
            {weekdays[i]}
          </label>
        ))}
      </fieldset>
      <p>Thứ Bảy nghỉ từ 12:00.</p>
      <h3>Chia khách theo tỉnh, thành</h3>
      <p>
        Nhiều người cùng tỉnh thì giao cho người đang giữ ít khách mới nhất.
        Không khớp ai thì chờ QLKD giao.
      </p>
      {reps.map((name, i) => (
        <Field
          key={name}
          name={"area" + i}
          label={name}
          value={(now.areas[name] ?? []).join(", ")}
          hint={i ? undefined : "Cách nhau bằng dấu phẩy."}
        />
      ))}
      <Check
        name="manual"
        label="Chia cả khách nhập tay và nhập từ tệp"
        hint="Để trống người phụ trách khi nhập thì quy tắc trên sẽ chọn."
        value={!!now.manual}
      />
      <h3>Lưu giữ dữ liệu</h3>
      <div className="sx-fields">
        <Field
          name="leadMonths"
          type="number"
          label="Khách tiềm năng (tháng)"
          min={1}
          max={120}
          step={1}
          value={now.leadMonths}
          required
        />
        <Field
          name="eraseDays"
          type="number"
          label="Hạn xử lý yêu cầu xóa (ngày)"
          min={1}
          max={365}
          step={1}
          value={now.eraseDays}
          required
        />
      </div>
      {known.length > 0 && (
        <>
          <h3>Giai đoạn đã xếp thêm</h3>
          {known.map((x) => (
            <p key={x.source + x.raw}>
              {sourceNames[x.source as Source]}: “{x.raw}” → {stageLabel(x.id)}
            </p>
          ))}
        </>
      )}
    </Dialog>
  );
}
