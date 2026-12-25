"use client";
// Dữ liệu cá nhân khi chạy với phiên thật: tìm một người, xem, sửa, rút đồng ý, yêu cầu xóa và duyệt xóa.
import { useState, type FormEvent } from "react";
import type { z } from "zod";
import { Facts, Field, read } from "../SalesUI";
import { MiniTable, Status } from "../record/CustomerTabs";
import { clock } from "./LeadWeb";
import {
  call,
  denied,
  Drawer,
  entries,
  explain,
  Form,
  formFacts,
  formName,
  List,
  site,
  useDetail,
  type Ctx,
} from "./LiveKit";
import { partyNames, purposeNames } from "../../../lib/crm/web-view";
import { num } from "../../../lib/crm/sales-calc";
import { purposes, type Purpose } from "../../../lib/web/contract";
import {
  dueView,
  erasureRow,
  foundView,
  personView,
  type ErasureRow,
  type WebCommand,
} from "../../../lib/web/live";

type Found = z.infer<typeof foundView>;
type Person = Pick<Found["rows"][number], "kind" | "id">;
type Item = Extract<WebCommand, { op: "privacy.expire" }>["items"][number];

type Fact = [string, string | null];

const kindNames = {
  customer: "Khách hàng",
  lead: "Phiếu từ web",
  request: "Yêu cầu đại lý",
  drawing: "Bản vẽ trong phiếu",
  failure: "Sự kiện lỗi",
} as const;
const stateNames = {
  open: "Chờ duyệt",
  done: "Đã xóa",
  refused: "Từ chối xóa",
} as const;
const originNames = {
  person: "Theo yêu cầu",
  retention: "Đến hạn lưu giữ",
} as const;
const erasedText =
  "Đã xóa dữ liệu cá nhân của người này. Chứng từ và số liệu vẫn được giữ.";

export function LivePrivacy({ c }: { c: Ctx }) {
  const [person, open] = useState<Person>();
  const show = (p: Person) => {
    c.clear();
    open(p);
  };
  return (
    <>
      <Find c={c} show={show} />
      <Erasures c={c} show={show} />
      {c.can("privacy.approve") && <Due c={c} />}
      {person && (
        <PersonDetail
          key={person.id}
          c={c}
          {...person}
          close={() => open(undefined)}
        />
      )}
    </>
  );
}

function Find({ c, show }: { c: Ctx; show: (p: Person) => void }) {
  const [found, set] = useState<Found>(),
    [problem, fail] = useState(""),
    [busy, hold] = useState(false);
  async function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = read(new FormData(e.currentTarget), "text").trim();
    set(undefined);
    fail("");
    if (text.length < 3) return fail("Nhập ít nhất 3 ký tự.");
    hold(true);
    try {
      set(await call(foundView, "", { op: "privacy.find", text }));
    } catch (error) {
      if (denied(error)) return c.lost();
      fail(explain(error));
    } finally {
      hold(false);
    }
  }
  return (
    <section className="panel sx-stack" aria-busy={busy}>
      <h2>Tìm dữ liệu của một người</h2>
      <form className="sx-line" onSubmit={(e) => void search(e)}>
        <Field
          name="text"
          label="Tên, điện thoại, email hoặc mã khách"
          hint="Mã khách, điện thoại và email phải đủ. Tên có thể gõ một phần."
          required
        />
        <button type="submit" disabled={busy}>
          Tìm
        </button>
      </form>
      {problem && (
        <p className="sx-bad" role="alert">
          {problem}
        </p>
      )}
      {found && (
        <>
          <MiniTable
            title="Kết quả tìm"
            head={["Tên", "Loại", "Mã", "Nhận lúc", "Trạng thái"]}
            rows={found.rows.map((r) => ({
              key: r.kind + r.id,
              cells: [
                <button
                  key="o"
                  type="button"
                  className="record"
                  onClick={() => show(r)}
                >
                  {r.label}
                </button>,
                kindNames[r.kind],
                r.code ?? "—",
                r.at ? clock(r.at) : "—",
                <Status key="s" value={r.erased ? "Đã xóa" : "Đang lưu"} />,
              ],
            }))}
            empty="Không có ai khớp trong phạm vi của bạn."
          />
          {found.more && <p>Còn người khớp chưa hiện. Gõ rõ hơn để thu hẹp.</p>}
        </>
      )}
    </section>
  );
}

function PersonDetail({
  c,
  kind,
  id,
  close,
}: Person & { c: Ctx; close: () => void }) {
  const { data: p, wait } = useDetail(
    c,
    personView,
    "view=person&kind=" + kind + "&id=" + id,
  );
  if (!p)
    return (
      <Drawer c={c} title={kindNames[kind]} close={close}>
        {wait}
      </Drawer>
    );
  const update = c.can("privacy.update"),
    editable =
      p.editable && update && (kind !== "lead" || c.can("lead.update"));
  return (
    <Drawer c={c} title={p.name} close={close}>
      {p.erased_at && (
        <p className="sx-good" role="status">
          {erasedText}
        </p>
      )}
      {p.customer && (
        <p>Hồ sơ này đã thành khách hàng. Sửa và xóa ở hồ sơ khách.</p>
      )}
      <Facts
        items={[
          ["Loại", kindNames[kind]],
          [kind === "customer" ? "Mã khách cũ" : "Mã phiếu", p.code],
          ...(kind === "request"
            ? [["Người liên hệ", p.contact_name] as Fact]
            : []),
          ["Điện thoại", p.phone_raw],
          ["Email", p.email],
          ["Tỉnh", p.province],
          [
            "Nguồn",
            p.origin?.startsWith("web:")
              ? "Web " + site(p.origin.slice(4))
              : p.origin,
          ],
          ...(kind === "request"
            ? ([
                ["Người giới thiệu", p.sale_email],
                ["Ghi chú", p.note],
              ] as Fact[])
            : []),
          ...(p.accounts.length
            ? [
                [
                  "Tài khoản web",
                  p.accounts
                    .map((a) => site(a.source) + ": " + a.ref)
                    .join(", "),
                ] as Fact,
              ]
            : []),
          ...(p.erased_at ? [["Xóa lúc", clock(p.erased_at)] as Fact] : []),
        ]}
      />
      {p.forms.map((f) => (
        <section key={f.id} className="sx-stack">
          <h3>
            {site(f.source)} · {formName(f.form)} · {clock(f.received_at)}
          </h3>
          <Facts
            items={[
              ["Tên trong phiếu", f.name],
              ["Điện thoại", f.phone_raw],
              ["Email", f.email],
              ["Tỉnh", f.province],
              ["Đối tượng", f.party && (partyNames[f.party] ?? f.party)],
              ["Nội dung", f.message],
              ...formFacts(f.detail),
            ]}
          />
        </section>
      ))}
      <section className="sx-stack">
        <h3>Sự đồng ý</h3>
        <MiniTable
          title="Lịch sử đồng ý"
          head={["Mục đích", "Kết quả", "Thời điểm", "Nguồn"]}
          empty="Chưa có lần đồng ý nào."
          rows={p.consents.map((x, i) => ({
            key: String(i),
            cells: [
              purposeNames[x.purpose],
              <Status key="s" value={x.granted ? "Đồng ý" : "Từ chối"} />,
              clock(x.at),
              x.by_staff
                ? "Nhân viên ghi" + (x.note ? ": " + x.note : "")
                : "Web",
            ],
          }))}
        />
      </section>
      {p.erasures.length > 0 && (
        <section className="sx-stack">
          <h3>Yêu cầu xóa</h3>
          <MiniTable
            title="Yêu cầu xóa"
            head={["Loại", "Ghi lúc", "Hạn", "Trạng thái"]}
            empty=""
            rows={p.erasures.map((e) => ({
              key: e.id,
              cells: [
                originNames[e.origin],
                clock(e.requested_at),
                clock(e.due_at),
                <Status key="s" value={stateNames[e.status]} />,
              ],
            }))}
          />
        </section>
      )}
      {editable && (
        <Form
          key={"edit" + p.version}
          c={c}
          title="Sửa thông tin"
          save="Lưu"
          onSave={(f) =>
            void c.send(
              {
                op: "privacy.correct",
                kind,
                id,
                version: p.version,
                name: read(f, "name"),
                phone: read(f, "phone"),
                email: read(f, "email"),
                province: read(f, "province"),
              },
              "Đã sửa thông tin.",
            )
          }
        >
          <Field
            name="name"
            label={kind === "request" ? "Người liên hệ" : "Tên"}
            value={p.contact_name ?? p.name}
            required
          />
          <Field
            name="phone"
            label="Điện thoại"
            value={p.phone_raw ?? ""}
            required={kind !== "customer"}
          />
          <Field
            name="email"
            type="email"
            label="Email"
            value={p.email ?? ""}
          />
          <Field name="province" label="Tỉnh" value={p.province ?? ""} />
        </Form>
      )}
      {update && !p.erased_at && kind !== "lead" && !p.customer && (
        <Form
          key={"consent" + p.consents.length}
          c={c}
          title="Ghi nhận khách đổi ý"
          save="Ghi nhận"
          onSave={(f) =>
            void c.send(
              {
                op: "privacy.consent",
                kind,
                id,
                purpose: read(f, "purpose") as Purpose,
                granted: read(f, "granted") === "yes",
                reason: read(f, "reason"),
              },
              "Đã ghi sự đồng ý.",
            )
          }
        >
          <Field
            name="purpose"
            label="Mục đích"
            options={purposes.map((x) => [x, purposeNames[x]])}
            required
          />
          <Field
            name="granted"
            label="Kết quả"
            options={[
              ["yes", "Đồng ý"],
              ["no", "Rút đồng ý"],
            ]}
            required
          />
          <Field
            name="reason"
            label="Căn cứ"
            hint="Ví dụ: khách nói qua điện thoại. Không ghi tên hoặc số điện thoại."
            required
          />
        </Form>
      )}
      {update && p.erasable && (
        <Form
          key={"erase" + p.erasures.length}
          c={c}
          title="Yêu cầu xóa dữ liệu"
          save="Gửi yêu cầu xóa"
          onSave={(f) =>
            void c.send(
              { op: "privacy.request", kind, id, reason: read(f, "reason") },
              "Đã ghi yêu cầu xóa. Người có quyền sẽ duyệt.",
            )
          }
        >
          <Field
            name="reason"
            label="Lý do"
            hint="Chưa xóa ngay. Người có quyền phải duyệt."
            required
          />
        </Form>
      )}
    </Drawer>
  );
}

const subjectName = (e: ErasureRow) => e.label ?? "Ngoài phạm vi của bạn";
function Erasures({ c, show }: { c: Ctx; show: (p: Person) => void }) {
  return (
    <List
      c={c}
      title="Yêu cầu xóa dữ liệu"
      view="erasures"
      shape={erasureRow}
      head={["Người", "Loại", "Nguồn", "Ghi lúc", "Hạn xử lý", "Trạng thái"]}
      empty="Chưa có yêu cầu xóa nào."
      filters={[
        { name: "status", label: "Trạng thái", options: entries(stateNames) },
      ]}
      cells={(e) => [
        subjectName(e),
        kindNames[e.kind],
        originNames[e.origin],
        clock(e.requested_at),
        e.late ? (
          <Status key="l" value={"Quá hạn từ " + clock(e.due_at)} />
        ) : (
          clock(e.due_at)
        ),
        <Status key="s" value={stateNames[e.status]} />,
      ]}
      detail={(id, close, e) => (
        <ErasureDetail
          c={c}
          e={e}
          close={close}
          show={() => {
            close();
            if (
              e.kind === "customer" ||
              e.kind === "lead" ||
              e.kind === "request"
            )
              show({ kind: e.kind, id: e.subject });
          }}
        />
      )}
    />
  );
}
function ErasureDetail({
  c,
  e,
  close,
  show,
}: {
  c: Ctx;
  e: ErasureRow;
  close: () => void;
  show: () => void;
}) {
  const base = { op: "privacy.decide", id: e.id, version: e.version } as const,
    decide = e.status === "open" && c.can("privacy.approve");
  return (
    <Drawer c={c} title={subjectName(e)} close={close}>
      <Facts
        items={[
          ["Trạng thái", <Status key="s" value={stateNames[e.status]} />],
          ["Loại", kindNames[e.kind]],
          ["Nguồn", originNames[e.origin]],
          ["Ghi lúc", clock(e.requested_at)],
          ["Hạn xử lý", clock(e.due_at)],
          ["Lý do", e.reason],
          ["Xử lý lúc", e.decided_at && clock(e.decided_at)],
          ["Trả lời", e.answer],
        ]}
      />
      {e.kind !== "drawing" && e.kind !== "failure" && (
        <button type="button" onClick={show}>
          Xem dữ liệu đang giữ
        </button>
      )}
      {decide && (
        <>
          <Form
            key={"yes" + e.version}
            c={c}
            title="Duyệt xóa"
            save="Xóa vĩnh viễn"
            onSave={(f) =>
              void c.send(
                { ...base, approve: true, checked: f.get("checked") === "on" },
                "Đã xóa dữ liệu cá nhân. Chứng từ vẫn được giữ.",
              )
            }
          >
            <p>
              Tên, điện thoại, email và nội dung khách gửi sẽ bị thay bằng “Đã
              ẩn danh”. Không khôi phục được. Mã khách, đơn hàng và số liệu vẫn
              giữ.
            </p>
            <label className="sx-line">
              <input type="checkbox" name="checked" required />{" "}
              {e.kind === "customer"
                ? "Tôi đã xem đơn hàng và công nợ: khách không còn đơn đang xử lý hoặc khoản nợ."
                : "Tôi đã đọc hồ sơ này và đồng ý xóa."}
            </label>
          </Form>
          <Form
            key={"no" + e.version}
            c={c}
            title="Từ chối xóa"
            save="Từ chối yêu cầu"
            onSave={(f) =>
              void c.send(
                { ...base, approve: false, answer: read(f, "answer") },
                "Đã ghi từ chối yêu cầu xóa.",
              )
            }
          >
            <Field
              name="answer"
              label="Lý do từ chối"
              hint="Ví dụ: còn công nợ chưa thanh toán."
              required
            />
          </Form>
        </>
      )}
    </Drawer>
  );
}

const keyOf = (r: { kind: string; subject: string }) =>
  r.kind + " " + r.subject;
function Due({ c }: { c: Ctx }) {
  const { data, wait } = useDetail(c, dueView, "view=due"),
    [picked, pick] = useState<string[]>([]),
    [sure, ask] = useState(false);
  if (!data)
    return (
      <section className="panel sx-stack">
        <h2>Đến hạn xóa</h2>
        {wait}
      </section>
    );
  const chosen = data.rows.filter((r) => picked.includes(keyOf(r)));
  async function erase() {
    const items: Item[] = chosen.map((r) => ({ kind: r.kind, id: r.subject }));
    ask(false);
    if (
      await c.send(
        { op: "privacy.expire", items },
        "Đã xóa " + items.length + " mục đến hạn.",
      )
    )
      pick([]);
  }
  return (
    <section className="panel sx-stack" aria-label="Đến hạn xóa">
      <h2>Đến hạn xóa</h2>
      <p>
        Khách tiềm năng giữ {data.lead_months} tháng từ lần liên hệ cuối, bản vẽ
        giữ {data.drawing_days} ngày. Khách hàng không bao giờ vào danh sách
        này. Không mục nào tự xóa.
      </p>
      <MiniTable
        title="Đến hạn xóa"
        head={["Chọn", "Loại", "Liên hệ cuối", "Đến hạn"]}
        rows={data.rows.map((r) => ({
          key: keyOf(r),
          cells: [
            <label key="c" className="sx-line">
              <input
                type="checkbox"
                checked={picked.includes(keyOf(r))}
                onChange={(e) => {
                  ask(false);
                  pick(
                    e.target.checked
                      ? [...picked, keyOf(r)]
                      : picked.filter((k) => k !== keyOf(r)),
                  );
                }}
              />{" "}
              {r.label}
            </label>,
            kindNames[r.kind],
            clock(r.since),
            clock(r.due),
          ],
        }))}
        empty="Chưa có mục nào đến hạn."
      />
      {data.total > data.rows.length && (
        <p>
          Đang hiện {num(data.rows.length)} trong {num(data.total)} mục. Xử lý
          xong sẽ hiện tiếp.
        </p>
      )}
      {chosen.length > 0 &&
        (sure ? (
          <div className="sx-stack" role="group" aria-label="Xác nhận xóa">
            <p className="sx-bad">
              Xóa dữ liệu cá nhân của {num(chosen.length)} mục. Không khôi phục
              được.
            </p>
            <div className="sx-line">
              <button
                type="button"
                disabled={c.busy}
                onClick={() => void erase()}
              >
                Xóa vĩnh viễn
              </button>
              <button type="button" onClick={() => ask(false)}>
                Quay lại
              </button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={c.busy} onClick={() => ask(true)}>
            Xóa {num(chosen.length)} mục đã chọn
          </button>
        ))}
    </section>
  );
}
