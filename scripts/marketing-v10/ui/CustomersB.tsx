import { useState, useRef, useEffect } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Inbox,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import {
  areaVisible,
  careGate,
  lifeSummary,
  reminders,
  phases,
  programs,
  segments,
  touch,
  type Hold,
} from "../life";
import {
  localMoment,
  roleOf,
  type Ticket,
  type Command,
  type Snapshot,
} from "../operations";
import { norm, regions, products, stages } from "./logic";
import { options } from "./kit";
import { CaptureB } from "./CaptureB";
import { roomKey } from "./field";
export const journeys = [
  "intake",
  "field",
  "routing",
  "exceptions",
  "profiles",
  "lifecycle",
  "history",
  "capture",
  "remarketing",
  "care",
  "care-log",
];
type Props = {
  snap: Snapshot;
  rows: Ticket[];
  route: string;
  run: (c: Command) => Promise<Snapshot | undefined>;
  refresh: () => void;
  go: (h: string) => void;
  pick: (r: Ticket) => void;
};
const strategies = [
  [
    "Đại lý",
    "Zalo OA · Email · Sale",
    "Chính sách, mẫu mới, đào tạo và nhắc nhập hàng theo chu kỳ.",
  ],
  [
    "Kiến trúc sư",
    "Email · Gặp trực tiếp",
    "Catalogue, mặt cắt và công trình tham khảo đúng dòng sản phẩm.",
  ],
  [
    "Nhà thầu nhôm kính",
    "Sale · Zalo OA",
    "Giải pháp kỹ thuật, tiến độ và hỗ trợ thi công.",
  ],
  [
    "Chủ đầu tư",
    "Email · Sale",
    "Hồ sơ năng lực, dự án tương tự và lịch khảo sát.",
  ],
  [
    "Chủ nhà",
    "Sale · Zalo OA",
    "Mẫu cửa, ánh sáng, hẹn showroom. Xác minh trước khi chuyển đại lý.",
  ],
];
export function Resolve({
  item,
  rows,
  run,
}: {
  item: Hold;
  rows: Ticket[];
  run: Props["run"];
}) {
  const [note, set] = useState(""),
    [id, link] = useState("");
  return (
    <section className="bpanel">
      <h2>
        <AlertCircle />
        {item.reason} · {item.id}
      </h2>
      <p>
        {item.input.name} · {item.input.brand} · {item.input.interest} ·{" "}
        {item.input.phone} {item.input.email} · {item.by} ·{" "}
        {localMoment(item.at)}
        {"kind" in item.input && <> · {item.input.project} · {item.input.region} · {item.input.source}</>}
      </p>
      {item.result ? (
        <small>Đã đối chiếu · {item.result}</small>
      ) : (
        <div className="bfilters">
          <select
            aria-label="Hồ sơ đối chiếu"
            value={id}
            onChange={(e) => link(e.target.value)}
          >
            <option value="">Chọn hồ sơ đã xác minh</option>
            {rows
              .filter((t) => item.matches.includes(t.id))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} · {t.name} · {t.intake?.email} · {t.place.project} ·{" "}
                  {t.brand}
                </option>
              ))}
          </select>
          <input
            aria-label="Căn cứ xác minh"
            value={note}
            maxLength={240}
            placeholder="Căn cứ xác minh"
            onChange={(e) => set(e.target.value)}
          />
          <button
            disabled={!note.trim() || !id}
            onClick={() =>
              void run({ op: "reconcile", id: item.id, match: id, note })
            }
          >
            Gắn lượt tiếp nhận
          </button>
        </div>
      )}
    </section>
  );
}
const initial = {
  q: "",
  brand: "",
  segment: "",
  region: "",
  source: "",
  history: "",
  phase: "",
  state: "",
  channel: "Email" as (typeof touch)[number] | "Ads",
};
const next = [
  "Phân phối nội dung",
  "Tư vấn sản phẩm",
  "Xác minh",
  "Nuôi dưỡng",
  "Sale theo dõi",
  "Theo dõi giao hàng",
  "Chăm sóc sau bán",
  "Ghi nhận nhu cầu mới",
];
export function CustomersB({
  snap,
  rows,
  route,
  run,
  refresh,
  go,
  pick,
}: Props) {
  const { seat, now, marketing: m, holds } = snap;
  const scope = roomKey + seat + "." + route;
  const [f, set] = useState<typeof initial>(() => {
    try {
      return {
        ...initial,
        ...JSON.parse(sessionStorage.getItem(scope) || "{}"),
      };
    } catch {
      return initial;
    }
  });
  const [groupName, nameGroup] = useState("");
  const [saved, saveGroups] = useState<
    { label: string; conditions: typeof initial }[]
  >(() => {
    try {
      return JSON.parse(localStorage.getItem(scope + ".groups") || "[]");
    } catch {
      return [];
    }
  });
  const [network, setNetwork] = useState("Meta");
  const [page, num] = useState(0),
    [id, show] = useState(""),
    [msg, say] = useState("");
  const [note, add] = useState(""),
    [region, setRegion] = useState(""),
    [warranty, expire] = useState(""),
    [cycle, period] = useState("");
  const [kind, choose] = useState<(typeof programs)[number]>(programs[0]),
    [delay, wait] = useState(5);
  const dialog = useRef<HTMLDialogElement>(null);
  const t = rows.find((t) => t.id === id);
  const receivedAt = t?.receivedAt ?? t?.life?.at;
  useEffect(() => {
    if (id) dialog.current?.showModal();
  }, [id]);
  const update = (change: Partial<typeof initial>) => {
    const v = { ...f, ...change };
    set(v);
    num(0);
    sessionStorage.setItem(scope, JSON.stringify(v));
  };
  if (route === "capture" && roleOf(seat) === "Sale")
    return <CaptureB seat={seat} rows={rows} refresh={refresh} />;
  const life = lifeSummary(rows, m?.sales ?? []);
  const get = (x: Ticket) => life.get(x.id)!;
  const mark = route === "remarketing";
  const status = (x: Ticket) => reminders(x, now);
  const channel = f.channel;
  const gate = (x: Ticket) =>
    m ? careGate({ leads: rows, marketing: m }, x, channel, now) : "";
  const alerts = holds.filter((x) => !x.result).length;
  const scopeRows = rows.filter((x) => {
    if (route === "field" && !x.life?.by) return false;
    if (route === "routing" && x.stage >= 4) return false;
    if (route === "exceptions" && !status(x).length && !x.late) return false;
    if (route === "care-log" && !x.life?.runs.length) return false;
    if (mark && !x.life?.request && !x.life?.by) return false;
    return true;
  });
  const records = scopeRows.filter((x) => {
    const a = get(x);
    return (
      (!f.q ||
        norm(
          [
            x.name,
            x.id,
            x.contactId,
            x.intake?.phone,
            x.intake?.email,
            x.interest,
            x.owner,
            x.place.project,
          ].join(" "),
        ).includes(norm(f.q))) &&
      (!f.brand || x.brand === f.brand) &&
      (!f.region || x.region === f.region) &&
      (!f.source || x.source === f.source) &&
      (!f.segment || x.life?.segment === f.segment) &&
      (!f.phase || phases[a.phase] === f.phase) &&
      (!f.history || a.history === f.history) &&
      (!f.state ||
        (f.state === "Chờ xử lý"
          ? status(x).length || x.late
          : f.state === "Có thể chạy"
            ? !gate(x)
            : f.state === "Bị chặn"
              ? !!gate(x)
              : f.state === "Nhờ chăm sóc"
                ? x.life?.request
                : x.life?.device === f.state))
    );
  });
  const per = 20,
    max = Math.max(0, Math.ceil(records.length / per) - 1),
    p = Math.min(page, max);
  const active = new Set(
    rows
      .filter((x) => x.life?.runs.some((r) => r.status === "Chờ"))
      .map((x) => x.contactId),
  );
  const eligible = mark
    ? records.filter(
        (x) => !gate(x) && (channel === "Ads" || !active.has(x.contactId)),
      )
    : [];
  const unique = new Map(eligible.map((x) => [x.contactId, x]));
  const current = t && get(t);
  const sale = roleOf(seat) === "Sale";
  const filter = (
    key: keyof typeof initial,
    title: string,
    values: readonly string[],
  ) => (
    <select
      aria-label={title}
      value={f[key]}
      onChange={(e) => update({ [key]: e.target.value })}
    >
      <option value="">{title}</option>
      {options(values)}
    </select>
  );
  const act = async (c: Command) => {
    const res = await run(c);
    say(
      res
        ? "Đã ghi nhận · " + localMoment(res.now)
        : "Chưa lưu. Kiểm tra trạng thái và quyền thao tác.",
    );
  };
  const open = (r: Ticket) => {
    show(r.id);
    say("");
    add("");
    setRegion(r.place.region);
    expire("");
    period("");
  };
  const headline =
    route === "capture"
      ? "Bàn giao Sale"
      : route === "field"
        ? "Khách do Sale ghi nhận"
        : route === "routing"
          ? "Chờ phân công"
          : route === "exceptions"
            ? "Cần đối soát"
            : route === "lifecycle"
              ? "Vòng đời khách hàng"
              : route === "profiles"
                ? "Hồ sơ khách hàng 360°"
                : route === "history"
                  ? "Lịch sử chăm sóc"
                  : route === "care"
                    ? "Chiến lược chăm sóc"
                    : mark
                      ? "Tiếp thị lại"
                      : route === "care-log"
                        ? "Nhật ký vận hành"
                        : "Tiếp nhận dữ liệu";
  return (
    <div className="bview vx">
      {route === "care" && (
        <section className="bpanel">
          <h2>Chương trình theo đối tượng</h2>
          <div className="vxCards">
            {strategies.map(([name, ch, body]) => (
              <button
                key={name}
                aria-pressed={f.segment === name}
                onClick={() => update({ segment: name })}
              >
                <strong>{name}</strong>
                <small>{ch}</small>
                {body}
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="bpanel">
        <div className="bline">
          <h2>
            <Inbox />
            {headline}
          </h2>
          {sale ? (
            <button className="bmain" onClick={() => go("capture")}>
              Ghi nhận khách
            </button>
          ) : (
            m && (
              <button onClick={() => go("exceptions")}>
                {alerts} lượt cần xác minh <ArrowUpRight />
              </button>
            )
          )}
        </div>
        {mark ? (
          <>
            <p>
              Chọn kênh và điều kiện để thử tập khách. Mỗi liên hệ được tính một
              lần. Mở hồ sơ để hẹn chăm sóc.
            </p>
            <div className="bfilters">
              {([...touch, "Ads"] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={k === channel}
                  onClick={() => update({ channel: k })}
                >
                  {k === "Ads" ? "Quảng cáo" : k}
                </button>
              ))}
              <strong>{unique.size} khách đủ điều kiện</strong>
              <div className="bfilters">
                <input
                  placeholder="Tên nhóm động"
                  aria-label="Tên nhóm động"
                  maxLength={80}
                  value={groupName}
                  onChange={(e) => nameGroup(e.target.value)}
                />
                <button
                  disabled={!groupName.trim()}
                  onClick={() => {
                    const value = [
                      ...saved.filter((x) => x.label !== groupName.trim()),
                      { label: groupName.trim(), conditions: { ...f, q: "" } },
                    ];
                    localStorage.setItem(
                      scope + ".groups",
                      JSON.stringify(value),
                    );
                    saveGroups(value);
                    nameGroup("");
                  }}
                >
                  Lưu nhóm theo bộ lọc
                </button>
                {saved.map((x) => (
                  <button key={x.label} onClick={() => update(x.conditions)}>
                    {x.label}
                  </button>
                ))}
              </div>
              <small>
                Nhóm lưu điều kiện trên máy, bỏ qua ô tìm tên. Mỗi lần mở sẽ xét
                lại danh sách.
              </small>
              {channel === "Ads" ? (
                <div className="bfilters">
                  {["Meta", "Google Ads", "TikTok Ads"].map((k) => (
                    <button
                      key={k}
                      aria-pressed={network === k}
                      onClick={() => setNetwork(k)}
                    >
                      {k}
                    </button>
                  ))}
                  <strong>
                    {network} · {unique.size} khách · Chưa tải lên
                  </strong>
                </div>
              ) : (
                <div className="bfilters">
                  <select
                    aria-label="Chương trình cho nhóm"
                    value={kind}
                    onChange={(e) =>
                      choose(
                        programs.find((k) => k === e.target.value) ??
                          programs[0],
                      )
                    }
                  >
                    {options(programs)}
                  </select>
                  <label>
                    Sau (phút){" "}
                    <input
                      type="number"
                      min="1"
                      max="43200"
                      value={delay}
                      onChange={(e) => wait(Number(e.target.value))}
                    />
                  </label>
                  <button
                    className="bmain"
                    disabled={!unique.size || unique.size > 5000}
                    onClick={() =>
                      act({
                        op: "audience",
                        ids: [...unique.values()].map((x) => x.id),
                        channel,
                        kind,
                        delay,
                      })
                    }
                  >
                    Hẹn thử cho {unique.size} khách
                  </button>
                  {!id && <span role="status">{msg}</span>}
                </div>
              )}
              {channel === "Ads" && (
                <small>
                  Meta · Google Ads · TikTok Ads — mô phỏng tệp đủ điều kiện.
                  Không chuyển dữ liệu ra ngoài.
                </small>
              )}
            </div>
          </>
        ) : (
          <p>
            Một hàng cho mỗi nhu cầu. Bấm tên khách để xem lịch sử và việc tiếp
            theo.
          </p>
        )}
        <div className="vxCards">
          {[
            ["Tất cả nhu cầu", scopeRows.length, ""],
            [
              "Chờ xử lý",
              scopeRows.filter((x) => status(x).length || x.late).length,
              "Chờ xử lý",
            ],
            [
              "Nhờ chăm sóc",
              scopeRows.filter((t) => t.life?.request).length,
              "Nhờ chăm sóc",
            ],
            [
              "Sale · Điện thoại",
              scopeRows.filter((t) => t.life?.device === "mobile").length,
              "mobile",
            ],
          ].map(([k, v, s]) => (
            <button
              key={k}
              aria-pressed={f.state === s}
              onClick={() => update({ state: String(s) })}
            >
              {k}
              <strong>{v}</strong>
            </button>
          ))}
        </div>
        {route === "lifecycle" && (
          <div className="vxSteps">
            {phases.map((label, i) => (
              <button
                key={label}
                aria-pressed={f.phase === label}
                onClick={() => update({ phase: label })}
              >
                <small>0{i + 1}</small>
                {label}
                <strong>
                  {i < 2 ? "—" : rows.filter((x) => get(x).phase === i).length}
                </strong>
              </button>
            ))}
          </div>
        )}
        {route === "lifecycle" && (
          <small>
            Nhận biết và quan tâm được đo bằng lượt trên phễu. Chỉ đếm nhu cầu
            từ khi có hồ sơ.
          </small>
        )}
      </section>
      {route === "exceptions" &&
        holds.map((h) => <Resolve key={h.id} item={h} run={run} rows={rows} />)}
      <section className="bpanel">
        <div className="bfilters vxFilters">
          <label className="vxSearch">
            <Search aria-hidden="true" />
            <input
              value={f.q}
              placeholder="Tìm khách, công trình, Sale"
              aria-label="Tìm khách tiếp nhận"
              onChange={(e) => update({ q: e.target.value })}
            />
          </label>
          {filter("brand", "Thương hiệu", products)}
          {filter("source", "Nguồn khách", [
            ...new Set(rows.map((t) => t.source)),
          ])}
          {filter("region", "Khu vực", regions)}
          {filter("segment", "Đối tượng", segments)}
          {filter("history", "Lịch sử mua", [
            "Mới hoàn toàn",
            "Đã liên hệ chưa mua",
            "Đã mua",
          ])}
          {filter("phase", "Giai đoạn", phases)}
          {filter("state", "Trạng thái", [
            "Chờ xử lý",
            "Nhờ chăm sóc",
            "mobile",
            "desktop",
            ...(mark ? ["Có thể chạy", "Bị chặn"] : []),
          ])}
          <button onClick={() => update(initial)}>Bỏ lọc</button>
        </div>
        <div className="bline">
          <strong>
            {records.length} nhu cầu ·{" "}
            {new Set(records.map((x) => x.contactId)).size} khách
          </strong>
          <small>Bộ lọc tự lưu trong phiên</small>
        </div>
        <div className="vxTable">
          <table>
            <thead>
              <tr>
                {[
                  "Khách hàng",
                  "Nguồn tiếp nhận",
                  "Nhu cầu",
                  "Vòng đời",
                  "Phụ trách",
                  mark
                    ? "Điều kiện"
                    : route === "care-log"
                      ? "Lần chạy gần nhất"
                      : "Việc tiếp theo",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.slice(p * per, (p + 1) * per).map((x) => (
                <tr key={x.id} onClick={() => open(x)}>
                  <td>
                    <button onClick={() => open(x)}>
                      {x.name}
                      <ArrowUpRight />
                    </button>
                    <small>
                      {x.id} · {get(x).history}
                    </small>
                  </td>
                  <td>
                    {x.source}{m?.threads.some(t=>t.lead===x.id && t.source==="Chatbot") && <small>Qua Chatbot</small>}
                    <small>
                      {x.life?.by
                        ? x.life.by +
                          " · " +
                          (x.life.device === "mobile"
                            ? "Điện thoại"
                            : "Máy tính")
                        : x.region}
                    </small>
                  </td>
                  <td>
                    {x.brand} · {x.interest || "Cần làm rõ"}
                    <small>
                      {get(x).another ? "Nhu cầu mới · " : ""}
                      {x.place.project}
                    </small>
                  </td>
                  <td>
                    {phases[get(x).phase]}
                    <small>{x.rework ? "Cần bổ sung" : stages[x.stage]}</small>
                  </td>
                  <td>
                    {x.life?.territory
                      ? "QLKD"
                      : x.stage < 4
                        ? "Marketing"
                        : x.owner}
                    <small>{x.region}</small>
                  </td>
                  <td>
                    {mark
                      ? gate(x) ||
                        (active.has(x.contactId) && channel !== "Ads"
                          ? "Đã có lịch"
                          : "Có thể chạy")
                      : route === "care-log"
                        ? x.life?.runs.at(-1)?.status
                        : x.rework ? "Bổ sung cho " + x.rework.from + " · " + x.rework.note : status(x)[0] || next[get(x).phase]}
                    {x.late && <small className="vxWarn">Quá hạn xử lý</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!records.length && (
          <p>Chưa có hồ sơ phù hợp. Kiểm tra nguồn và bộ lọc.</p>
        )}
        <div className="bline">
          <button disabled={!p} onClick={() => num(p - 1)}>
            Trang trước
          </button>
          Trang {p + 1} / {max + 1}
          <button disabled={p >= max} onClick={() => num(p + 1)}>
            Trang sau
          </button>
        </div>
      </section>
      {t && current && (
        <dialog
          ref={dialog}
          className="vxSheet"
          aria-label="Hồ sơ 360°"
          onClose={() => show("")}
        >
          <div className="bline">
            <h2>
              <Users />
              {t.name}
            </h2>
            <button
              aria-label="Đóng hồ sơ"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <p>
            {t.contactId} · {t.life?.segment || "Chưa phân loại"} ·{" "}
            {current.history}
          </p>
          <h3>
            {t.brand} · {t.interest || "Chờ bổ sung"}{" "}
          </h3>
          <p>
            {t.intake?.phone} {t.intake?.email}
          </p>
          <p>
            {t.firstSource && t.firstSource !== t.source && (
              <small>Nguồn đầu tiên · {t.firstSource} · Nhu cầu này · </small>
            )}
            {t.source} · {t.place.project} · {t.place.ward} {t.region}
          </p>
          <p>
            {t.life?.note} {t.life?.expected}
          </p>
          <section className="bpanel">
            <strong>
              {phases[current.phase]} → {next[current.phase]}
            </strong>
            <small>
              {t.basis} · {t.owner} {t.nearby && "· Gợi ý phối hợp " + t.nearby}
            </small>
            {status(t).map((text) => (
              <small key={text} className="vxWarn">
                {text}
              </small>
            ))}
            <div className="bfilters">
              {rows
                .filter((x) => x.contactId === t.contactId)
                .map((x) => (
                  <button
                    key={x.id}
                    aria-pressed={x.id === id}
                    onClick={() => open(x)}
                  >
                    {x.id} · {x.brand}
                  </button>
                ))}
            </div>
          </section>
          {areaVisible(t, seat) && (
            <button
              className="bmain"
              onClick={() => act({ op: "resolveArea", id })}
            >
              Giao theo địa bàn · {t.life?.territory}
            </button>
          )}
          {m && t.stage < 4 && !t.life?.territory && (
            <div className="bfilters">
              <select
                aria-label="Bổ sung tỉnh thành"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              >
                <option value="">Chọn tỉnh thành</option>
                {options(regions)}
              </select>
              <input
                value={note}
                onChange={(e) => add(e.target.value)}
                placeholder="Bổ sung nhu cầu / lý do"
              />
              <button
                disabled={
                  !region || (!(t.interest && !t.rework) && !note.trim())
                }
                onClick={() =>
                  act({
                    op: "assign",
                    id,
                    place: { ...t.place, region },
                    supplement: note || undefined,
                  })
                }
              >
                Kiểm tra và giao
              </button>
            </div>
          )}
          {sale && (
            <>
              <div className="bfilters">
                {t.stage === 4 && (
                  <button
                    className="bmain"
                    onClick={() => act({ op: "take", id })}
                  >
                    Nhận hồ sơ
                  </button>
                )}
                {(
                  [
                    "Nhờ chăm sóc",
                    "Sale tiếp quản",
                    "Đã báo giá",
                    "Đã mua",
                    "Tái mua",
                    "Giới thiệu khách",
                  ] as const
                ).map((event) => (
                  <button
                    key={event}
                    disabled={t.stage < 5 && event !== "Nhờ chăm sóc"}
                    onClick={() => act({ op: "life", id, event })}
                  >
                    {event}
                  </button>
                ))}
              </div>
              {t.stage >= 5 && !t.life?.delivered && (
                <div className="bfilters">
                  <label>
                    Ngày nhắc bảo hành
                    <input
                      type="date"
                      value={warranty}
                      onChange={(e) => expire(e.target.value)}
                    />
                  </label>
                  {t.life?.segment === "Đại lý" && (
                    <label>
                      Chu kỳ đã biết (ngày)
                      <input
                        type="number"
                        min="1"
                        value={cycle}
                        onChange={(e) => period(e.target.value)}
                      />
                    </label>
                  )}
                  <button
                    onClick={() =>
                      act({
                        op: "life",
                        id,
                        event: "Đã giao hàng",
                        cycle: cycle ? Number(cycle) : undefined,
                        warranty: warranty
                          ? Date.parse(warranty + "T08:00:00+07:00")
                          : undefined,
                      })
                    }
                  >
                    Đã giao hàng
                  </button>
                </div>
              )}
              {t.life?.delivered && (
                <div className="bfilters">
                  {(
                    [
                      "Đã hỏi thăm",
                      "Hoàn tất nhắc bảo hành",
                      "Đã nhắc mua lại",
                    ] as const
                  )
                    .filter((e) => !t.life?.done.includes(e))
                    .map((event) => (
                      <button
                        key={event}
                        onClick={() => act({ op: "life", id, event })}
                      >
                        {event}
                      </button>
                    ))}
                </div>
              )}
            </>
          )}
          <h3>
            <ShieldCheck size={16} /> Quyền nhận tin
          </h3>
          <p>
            {t.life?.proof || "Chưa ghi nhận bằng chứng trong biểu mẫu Sale"}
          </p>
          {m && (
            <div className="bfilters">
              {touch.map((k) => (
                <button
                  key={k}
                  aria-pressed={channel === k}
                  onClick={() => update({ channel: k })}
                >
                  {k}
                </button>
              ))}
              {gate(t) ? (
                <small>{gate(t)}</small>
              ) : (
                channel !== "Ads" && (
                  <>
                    <select
                      aria-label="Kịch bản"
                      value={kind}
                      onChange={(e) =>
                        choose(
                          programs.find((k) => k === e.target.value) ??
                            programs[0],
                        )
                      }
                    >
                      {options(programs)}
                    </select>
                    <label>
                      Sau (phút){" "}
                      <input
                        type="number"
                        min="1"
                        max="43200"
                        value={delay}
                        onChange={(e) => wait(Number(e.target.value))}
                      />
                    </label>
                    <button
                      className="bmain"
                      onClick={() =>
                        act({ op: "nurture", id, channel, kind, delay })
                      }
                    >
                      Hẹn gửi thử
                    </button>
                  </>
                )
              )}
            </div>
          )}
          {(m || sale) && (
            <div className="bfilters">
              <button
                onClick={() => act({ op: "life", id, event: "Khách phản hồi" })}
              >
                Khách phản hồi
              </button>
              <button
                onClick={() => act({ op: "life", id, event: "Rút đồng ý" })}
              >
                Rút đồng ý
              </button>
            </div>
          )}
          <p role="status">{msg}</p>
          {t.life?.runs.map((r, i) => (
            <p key={i}>
              {r.kind} · {r.channel} · {localMoment(r.due)} · {r.status}{" "}
              {r.reason}
            </p>
          ))}
          <h3>Hành trình · {phases[current.phase]}</h3>
          <p>
            {receivedAt !== undefined
              ? "Ghi nhận " + localMoment(receivedAt)
              : "Mốc tiếp nhận chưa có"}{" "}
            {t.assignedAt && " · Giao " + localMoment(t.assignedAt)}
            {t.assignedAt && " · Hạn phản hồi " + localMoment(t.due)}{" "}
            {t.acceptedAt && " · Nhận " + localMoment(t.acceptedAt)}
          </p>
          <p>
            {t.life?.bought && "Mua " + localMoment(t.life.bought)}{" "}
            {t.life?.delivered &&
              " · Giao hàng " + localMoment(t.life.delivered)}{" "}
            {t.life?.warranty &&
              " · Nhắc bảo hành " + localMoment(t.life.warranty)}
          </p>
          <h3>Lịch sử nhu cầu</h3>
          {t.history
            .slice()
            .reverse()
            .map((x, i) => (
              <p key={i}>
                <Check size={14} /> {x}
              </p>
            ))}
          <button
            onClick={() => {
              dialog.current?.close();
              pick(t);
            }}
          >
            Mở hồ sơ Lead
          </button>
        </dialog>
      )}
    </div>
  );
}
