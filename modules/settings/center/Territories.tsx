import { useId, useState } from "react";
import { MapPinned, Network, ShieldCheck, ArrowRight } from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import { searchApp } from "../../../components/crm/launcher-behavior";
import { provinces } from "../logic/lists";
import { visibleSites, type Place } from "../logic/network";
import { silhouette } from "./NetworkMap";
import { Changes, Editor } from "./Editor";
import type { Registry } from "../logic/registry";
import type { Context } from "../Center";
import {
  assign,
  decidePermit,
  decideVisit,
  findArea,
  managers,
  proposeVisit,
  personalStats,
  regionalStats,
  regions,
  requestPermit,
  sameArea,
  sellers,
  territoryStart,
  titles,
  validPermit,
  workFor,
  type Area,
  type Metric,
  type Region,
  type TerritoryBook,
  type Visit,
} from "../logic/territories";

type Props = { ctx: Context; reg: Registry; tab: string };
type Panel = Props & {
  state: TerritoryBook;
  store: (op: () => TerritoryBook, label: string, after?: () => void) => void;
};
const label = (a?: Area) => (a ? a.city + (a.ward ? " · " + a.ward : "") : "");
const lead = (a?: Area) =>
  a?.owner
    ? "Đội " + sellers.find((s) => s.name === a.owner)?.team + " · " + a.owner
    : "Chưa giao";
const summary = (keys: Metric[]) =>
  keys.map((k) => titles[k]).join(" · ") || "Không cấp chỉ số miền";
const dn = (s: string) => s.split("-").reverse().join("/");
function Zones({ zone, pick, sites }: { zone: Region; pick: (z: Region) => void; sites:Place[] }) {
  const id = useId();
  return (
    <div className="tz-map">
      <svg viewBox="0 0 166 215" aria-hidden="true">
        <defs>
          <clipPath id={id}>
            <path d={silhouette} />
          </clipPath>
        </defs>
        <g clipPath={"url(#" + id + ")"}>
          {regions.map((z, i) => (
            <rect
              key={z}
              width={170}
              height={[66, 88, 62][i]}
              y={[0, 66, 154][i]}
              fill={["#3173e3", "#10ae94", "#9266e5"][i]}
              opacity={z === zone ? 1 : 0.34}
              onClick={() => pick(z)}
            />
          ))}
        </g>
        {sites.map(({x,y,id}, i) => (
          <circle
            key={id}
            cx={x}
            cy={y}
            r={5}
            stroke="white"
            strokeWidth={2}
            fill={["#145acb", "#008674", "#7b4dc2"][i]}
            pointerEvents="none"
          />
        ))}
      </svg>
      {regions.map((z, i) => (
        <button key={z} aria-pressed={zone === z} onClick={() => pick(z)}>
          Miền {z}
          <small>{sites[i].name}</small>
        </button>
      ))}
    </div>
  );
}
function Assignment({
  state,
  ctx,
  source,
  close,
}: {
  state: TerritoryBook;
  ctx: Context;
  source: Area;
  close: () => void;
}) {
  const [snapshot] = useState(state),
    [area, set] = useState(source),
    [error, warn] = useState(""),
    [review, see] = useState(false);
  const old = snapshot.areas.find((a) => sameArea(a, area));
  const stale = state.version !== snapshot.version;
  const revise = (patch: Partial<Area>) => {
    warn("");
    set({ ...area, ...patch });
  };
  const save = () => {
    try {
      if (!area.ward.trim() && source.ward.trim())
        throw Error("Giữ tên xã/phường khi điều chỉnh.");
      const next = assign(state, ctx.actor, area, snapshot.version);
      if (!review) {
        see(true);
        return;
      }
      ctx.change(
        { ...ctx.book, territories: next },
        "Phân vùng · " +
          label(area) +
          " · " +
          (old?.zone ?? "Mới") +
          " → " +
          area.zone +
          " · " +
          lead(old) +
          " → " +
          lead(area),
        undefined,
        close,
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không thể lưu địa bàn.");
    }
  };
  return (
    <Editor
      title={(review ? "Tác động · " : "Phân công · ") + source.city}
      dirty={JSON.stringify(area) !== JSON.stringify(source)}
      close={close}
      submit={save}
      error={stale ? "Địa bàn đã thay đổi, hãy đóng và mở lại." : error}
      buttons={
        <>
          {review && (
            <button type="button" onClick={() => see(false)}>
              Quay lại
            </button>
          )}
          <button type="submit" className="sc-primary" disabled={stale}>
            {review ? "Lưu phân vùng" : "Xem tác động"}
          </button>
        </>
      }
    >
      {review ? (
        <>
          <Changes
            pairs={[
              ["Địa bàn", label(old), label(area)],
              ["Miền", old?.zone || "", area.zone],
              ["Đầu mối", lead(old), lead(area)],
            ]}
          />
          <div className="sc-tip">
            Áp dụng cho gợi ý mới. Không chuyển khách, đơn đang mở hoặc doanh số
            cũ.
            <p>
              {
                state.visits.filter(
                  (v) =>
                    v.stage === "Chờ duyệt" &&
                    v.destination !==
                      findArea(
                        assign(snapshot, ctx.actor, area, snapshot.version)
                          .areas,
                        v.city,
                        v.ward,
                      )?.owner &&
                    v.destination ===
                      findArea(snapshot.areas, v.city, v.ward)?.owner,
                ).length
              }{" "}
              phiếu công trình đang chờ sẽ cần lập lại.
            </p>
          </div>
        </>
      ) : (
        <>
          <p>
            Mỗi địa bàn chỉ có một đầu mối chính. Xã/phường đã phân công được ưu
            tiên trước tỉnh.
          </p>
          <fieldset>
            <legend>
              {source.ward
                ? "Điều chỉnh xã/phường"
                : "Giao tỉnh hoặc tách xã/phường"}
            </legend>
            <div className="vk-inputs">
              <label>
                Xã/phường
                <input
                  disabled={!!source.ward}
                  value={area.ward}
                  maxLength={90}
                  placeholder="Để trống nếu giao cả tỉnh"
                  onChange={(e) => revise({ ward: e.target.value })}
                />
              </label>
              <label>
                Miền phụ trách
                <select
                  value={area.zone}
                  onChange={(e) =>
                    revise({ zone: e.target.value as Region, owner: "" })
                  }
                >
                  {regions.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </label>
              <label>
                Đội và Sale phụ trách
                <select
                  value={area.owner}
                  onChange={(e) => revise({ owner: e.target.value })}
                >
                  <option value="">Chưa giao</option>
                  {sellers
                    .filter((s) => s.zone === area.zone)
                    .map((s) => (
                      <option value={s.name} key={s.name}>
                        Đội {s.team} · {s.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            {area.ward && old && !source.ward && (
              <p role="status">
                Đã có phân công xã/phường này. Lưu sẽ cập nhật đầu mối hiện tại.
              </p>
            )}
          </fieldset>
          <div className="sc-tip">
            Hiện tại · {lead(old ?? source)}
            {!old && " (theo tỉnh)"}
          </div>
        </>
      )}
    </Editor>
  );
}
function RegionPanel(p: Panel) {
  const sites=visibleSites(p.ctx.book.network).filter(s=>s.showroom);
  const { ctx, reg, state, tab } = p,
    m = useSales(),
    director = ctx.actor === "director",
    sale = ctx.actor === "sale",
    access = tab === "regional";
  const [zone, selectZone] = useState<Region>("Bắc"),
    [query, filter] = useState(""),
    [missing, only] = useState(false),
    [source, edit] = useState<Area | null>(null),
    [key, pick] = useState("");
  const authorized = state.applied.filter((v) => validPermit(reg, v));
  const choices = managers(reg).filter((u) =>
    authorized.some((v) => v.user === u.user && v.role === u.role),
  );
  const ambiguous = ctx.actor === "manager" && managers(reg).length > 1;
  const chosen = director
    ? choices.find((v) => v.key === key)
    : ctx.actor === "manager" && !ambiguous
      ? choices[0]
      : undefined;
  const mine = authorized.find(
    (v) => v.user === chosen?.user && v.role === chosen?.role,
  );
  const full = director && !chosen,
    team = sale ? sellers[0].team : mine?.team;
  const mySellers = sellers.filter(
    (r) => full || (sale ? r.name === sellers[0].name : r.team === team),
  );
  const rows = state.areas.filter(
    (a) => full || mySellers.some((s) => s.name === a.owner),
  );
  const zones = regions.filter(
    (z) =>
      full ||
      mySellers.some((s) => s.zone === z) ||
      authorized.some(
        (p) =>
          p.zone === z && p.user === chosen?.user && p.role === chosen?.role,
      ),
  );
  const selected = zones.includes(zone) ? zone : zones[0];
  const here = rows.filter((a) => a.zone === selected);
  const visible = here
    .filter(
      (a) =>
        (!missing || !a.owner) &&
        searchApp(label(a) + " " + lead(a)).includes(searchApp(query)),
    )
    .sort((a, b) => label(a).localeCompare(label(b), "vi"));
  const pickZone = (z: Region) => {
    selectZone(z);
    only(false);
    filter("");
  };
  const stats = sale
    ? personalStats([
        ...m.rows("customer"),
        ...m.rows("deal"),
        ...m.rows("order"),
      ])
    : selected
      ? regionalStats(
          [...m.rows("customer"), ...m.rows("deal"), ...m.rows("order")],
          state,
          reg,
          ctx.actor,
          selected,
          chosen?.key ?? "",
        )
      : {};
  return (
    <>
      <article>
        <div className="vk-bar">
          <h2>
            <Network size={19} /> VinaKIN · Đội kinh doanh
          </h2>
          <div className="vk-tools">
            {director && choices.length > 0 && (
              <label>
                Xem thử theo quản lý
                <select
                  value={chosen?.key || ""}
                  onChange={(e) => {
                    pick(e.target.value);
                    pickZone("Bắc");
                  }}
                >
                  {director && <option value="">Giám đốc · Công ty</option>}
                  {choices.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!sale && (
              <a href={access ? "#org/territories" : "#roles/regional"}>
                {access ? "Phân vùng kinh doanh" : "Quyền xem theo miền"} ↗
              </a>
            )}
            {(sale || director) && (
              <a href="#org/projects">Công trình liên miền ↗</a>
            )}
          </div>
        </div>
        {ctx.actor === "manager" && chosen && (
          <p>Tài khoản mẫu · {chosen.label}</p>
        )}
        {ambiguous ? (
          <p>
            Chưa xác định được tài khoản quản lý trong bản thử. Giám đốc có thể
            kiểm tra từng tài khoản bằng mục Xem thử theo quản lý.
          </p>
        ) : !zones.length ? (
          <p>
            Chưa có quản lý được duyệt trong bản thử. Quản trị đề xuất tại Quyền
            xem theo miền, Giám đốc xác nhận.
          </p>
        ) : (
          <>
            <div className="tz-branches">
              {zones.map((z) => (
                <button
                  key={z}
                  onClick={() => pickZone(z)}
                  aria-pressed={z === selected}
                >
                  <b>Miền {z}</b> · {sites[regions.indexOf(z)].name}
                  {mySellers
                    .filter((s) => s.zone === z)
                    .map((s) => (
                      <span key={s.name}>
                        Đội {s.team} <ArrowRight size={13} />
                        {s.name}
                        <small>
                          {rows.filter((a) => a.owner === s.name).length} địa
                          bàn
                        </small>
                      </span>
                    ))}
                  {!mySellers.some((s) => s.zone === z) && (
                    <small>Chỉ xem tổng hợp đã duyệt</small>
                  )}
                </button>
              ))}
            </div>
            {Object.keys(stats).length > 0 ? (
              <>
                <div className="tz-numbers">
                  {Object.entries(stats).map(([k, n]) => (
                    <div key={k}>
                      <small>{titles[k as Metric]}</small>
                      <b>
                        {n.toLocaleString("vi-VN")}
                        {k === "sales" || k === "debt" ? " đ" : ""}
                      </b>
                    </div>
                  ))}
                </div>
                <small>
                  {sale
                    ? "Cá nhân · " + sellers[0].name
                    : "Toàn miền " + selected}{" "}
                  · CRM mẫu, tất cả các kỳ theo người phụ trách. Doanh số đã trừ
                  hàng trả. Đổi địa bàn không chuyển người bán.
                </small>
              </>
            ) : (
              <p>
                {sale
                  ? "Chỉ hiển thị địa bàn cá nhân."
                  : "Chưa cấp chỉ số tổng hợp cho miền này."}
              </p>
            )}
          </>
        )}
      </article>
      {selected && (full || mySellers.some((s) => s.zone === selected)) && (
        <div className={"tz-layout" + (full ? "" : " tz-single")}>
          {full && (
            <article>
              <h2>
                <MapPinned size={18} />
                Bản đồ phân vùng
              </h2>
              <Zones zone={selected} pick={pickZone} sites={sites} />
              <small>
                Chọn vùng màu hoặc tên miền. Sơ đồ minh họa theo showroom, không
                thể hiện địa giới hành chính hay vị trí GPS.
              </small>
            </article>
          )}
          <article>
            <div className="vk-bar">
              <h2>
                {full
                  ? "Miền " + selected
                  : sale
                    ? "Địa bàn của tôi"
                    : "Chi tiết đội " + team}{" "}
                · {visible.length}
              </h2>
              {full && (
                <button aria-pressed={missing} onClick={() => only(!missing)}>
                  Chưa giao · {here.filter((v) => !v.owner).length}
                </button>
              )}
            </div>
            {full && (
              <p>
                Bấm tỉnh để giao đầu mối hoặc thêm xã/phường. Đơn vị và nhân
                viên lấy theo nhóm mẫu của CRM.
              </p>
            )}
            <div className="vk-filter">
              <input
                type="search"
                value={query}
                onChange={(e) => filter(e.target.value)}
                aria-label="Lọc địa bàn"
                placeholder="Tìm tỉnh, xã/phường, Sale…"
              />
            </div>
            <div className="tz-areas">
              {visible.map((a) =>
                full ? (
                  <button
                    key={label(a)}
                    data-free={!a.owner}
                    onClick={() => edit(a)}
                  >
                    <b>{label(a)}</b>
                    <small>{lead(a)}</small>
                  </button>
                ) : (
                  <div key={label(a)}>
                    <b>{label(a)}</b>
                    <small>{lead(a)}</small>
                  </div>
                ),
              )}
            </div>
            {!visible.length && (
              <p>Không có địa bàn chi tiết trong phạm vi đã chọn.</p>
            )}
          </article>
        </div>
      )}
      {source && full && (
        <Assignment
          ctx={ctx}
          state={state}
          source={source}
          close={() => edit(null)}
        />
      )}
    </>
  );
}

function Permits({ reg, state, ctx, store }: Panel) {
  const all = managers(reg),
    [selected, set] = useState(""),
    [zone, pick] = useState<Region>("Bắc"),
    [team, choose] = useState("B1"),
    [metrics, toggle] = useState<Metric[]>([]);
  const manager = all.find((u) => u.key === selected) ?? all[0];
  const current = state.applied.find(
    (v) => v.zone === zone && v.user === manager?.user,
  );
  const review = ctx.actor === "director";
  const fixed = state.applied.find(
    (v) => v.user === manager?.user && validPermit(reg, v),
  )?.team;
  const name = (user: string, role: string) =>
    all.find((u) => u.user === user && u.role === role)?.label ?? user;
  return (
    <article>
      <h2>
        <ShieldCheck size={20} /> Quyền xem số liệu toàn miền
      </h2>
      <p>
        Quản trị chọn tài khoản, vai trò, đội chính và chỉ số cho từng miền.
        Giám đốc duyệt trước khi áp dụng vào báo cáo thử. Không mở chi tiết đội
        khác hoặc cấp quyền xuất.
      </p>
      {!review &&
        (!manager ? (
          <div className="sc-tip">
            Chưa có tài khoản Quản lý kinh doanh đang hoạt động.{" "}
            <a href="#roles">Gán vai trò cho người dùng mẫu</a>, sau đó chuyển
            sang Giám đốc để <a href="#roles/pending">duyệt vai trò</a>.
          </div>
        ) : (
          <>
            <div className="tz-pickers">
              <label>
                Quản lý nhận quyền
                <select
                  value={manager.key}
                  onChange={(e) => {
                    set(e.target.value);
                    toggle([]);
                  }}
                >
                  {all.map((u) => (
                    <option key={u.key} value={u.key}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Đội xem chi tiết
                <select
                  disabled={!!fixed}
                  value={fixed || team}
                  onChange={(e) => choose(e.target.value)}
                >
                  {sellers.map((s) => (
                    <option key={s.team} value={s.team}>
                      {s.team} · Miền {s.zone}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Miền xem tổng hợp
                <select
                  value={zone}
                  onChange={(e) => {
                    pick(e.target.value as Region);
                    toggle([]);
                  }}
                >
                  {regions.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="vk-tools">
              {(Object.keys(titles) as Metric[]).map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    disabled={!manager.available.includes(k)}
                    checked={metrics.includes(k)}
                    onChange={(e) =>
                      toggle(
                        e.target.checked
                          ? [...metrics, k]
                          : metrics.filter((v) => v !== k),
                      )
                    }
                  />
                  {titles[k]}
                </label>
              ))}
            </div>
            <div className="sc-tip">
              Hiện tại ·{" "}
              {current && validPermit(reg, current)
                ? summary(current.metrics)
                : "Chưa cấp"}
              <p>Thay bằng · {summary(metrics)}</p>
              {current && (
                <small>
                  Chọn các chỉ số cần giữ. Bỏ chọn tất cả để đề nghị thu hồi.
                </small>
              )}
            </div>
            <button
              className="sc-primary"
              disabled={
                (!current && !metrics.length) ||
                state.pending.some(
                  (v) => v.user === manager.user && v.zone === zone,
                )
              }
              onClick={() =>
                store(
                  () =>
                    requestPermit(state, ctx.actor, reg, {
                      role: manager.role,
                      user: manager.user,
                      stamp: manager.stamp,
                      team: fixed || team,
                      zone,
                      metrics,
                    }),
                  "Trình quyền miền " +
                    zone +
                    " · " +
                    manager.user +
                    " · " +
                    summary(metrics),
                  () => toggle([]),
                )
              }
            >
              {metrics.length ? "Trình Giám đốc" : "Đề nghị thu hồi"}
            </button>
          </>
        ))}
      <h3>Đề nghị đang chờ · {state.pending.length}</h3>
      {state.pending.map((r) => (
        <div className="sc-tip" key={r.id}>
          <b>
            #{r.id} · {name(r.user, r.role)} · Đội {r.team} · Miền {r.zone}
          </b>
          <p>
            Trước ·{" "}
            {summary(
              state.applied.find(
                (v) =>
                  v.user === r.user && v.zone === r.zone && validPermit(reg, v),
              )?.metrics ?? [],
            )}
          </p>
          <p>Đề nghị · {summary(r.metrics)}</p>
          {!validPermit(reg, r) && (
            <p>
              Tài khoản hoặc quyền đã thay đổi. Cần trả lại và lập phiếu mới.
            </p>
          )}
          {review && (
            <div className="vk-tools">
              {[false, true].map((ok) => (
                <button
                  key={String(ok)}
                  disabled={ok && !validPermit(reg, r)}
                  className={ok ? "sc-primary" : ""}
                  onClick={() =>
                    store(
                      () => decidePermit(state, ctx.actor, reg, r.id, ok),
                      (ok ? "Duyệt" : "Trả lại") +
                        " quyền miền " +
                        r.zone +
                        " · " +
                        r.user +
                        " · " +
                        summary(r.metrics),
                    )
                  }
                >
                  {ok ? "Duyệt quyền miền" : "Trả lại"}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      <h3>Phạm vi đã duyệt · {state.applied.length}</h3>
      {state.applied.map((r) => (
        <div className="sc-row" key={r.id}>
          <span>
            {name(r.user, r.role)} · Đội {r.team}
            <small>
              Miền {r.zone} ·{" "}
              {validPermit(reg, r)
                ? summary(r.metrics)
                : "Tạm dừng do thay đổi vai trò"}
            </small>
          </span>
        </div>
      ))}
    </article>
  );
}
function Projects({ state, ctx, store }: Panel) {
  const m = useSales(),
    review = ctx.actor === "director",
    mine = sellers[0].name;
  const customers = m
    .rows("customer")
    .filter((c) => c.active && !c.mergedInto && (review || c.rep === mine));
  const [id, pick] = useState(""),
    [city, locate] = useState<string>("Đà Nẵng"),
    [ward, type] = useState(""),
    [job, task] = useState<Visit["job"]>("Khảo sát"),
    [day, date] = useState(""),
    [viewer, as] = useState(sellers[1].name);
  const customer = customers.find((c) => c.id === id) ?? customers[0],
    who = review ? viewer : mine;
  const area = findArea(state.areas, city, ward);
  const rows = state.visits.filter(
      (v) =>
        review ||
        (v.source === mine && customers.some((c) => c.id === v.customer)),
    ),
    incoming = workFor(state, who);
  return (
    <>
      <article>
        <h2>Công trình cần đội địa phương</h2>
        <p>
          Giữ nguyên hồ sơ gốc và người bán. Chỉ gửi phiếu việc mẫu gồm hạng
          mục, ngày và địa bàn sau khi Giám đốc duyệt. Không nhân đôi đơn hoặc
          doanh số.
        </p>
        {review ? (
          <p>Đổi sang Sale để lập yêu cầu mẫu.</p>
        ) : customer ? (
          <>
            <div className="tz-pickers">
              <label>
                Khách hàng của tôi
                <select
                  value={customer.id}
                  onChange={(e) => pick(e.target.value)}
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} · {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tỉnh có công trình
                <select
                  value={city}
                  onChange={(e) => {
                    locate(e.target.value);
                    type("");
                  }}
                >
                  {provinces.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                Xã/phường
                <input
                  value={ward}
                  maxLength={90}
                  onChange={(e) => type(e.target.value)}
                  list="tz-wards"
                />
              </label>
              <datalist id="tz-wards">
                {state.areas
                  .filter((a) => a.city === city && a.ward)
                  .map((a) => (
                    <option value={a.ward} key={a.ward} />
                  ))}
              </datalist>
              <label>
                Hạng mục
                <select
                  value={job}
                  onChange={(e) => task(e.target.value as Visit["job"])}
                >
                  {["Khảo sát", "Đo đạc", "Lắp đặt", "Bảo hành"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Ngày dự kiến
                <input
                  type="date"
                  value={day}
                  onChange={(e) => date(e.target.value)}
                />
              </label>
            </div>
            <p className="sc-tip">
              Đầu mối theo {area?.ward ? "xã/phường" : "tỉnh"} · {lead(area)}
              {area?.owner === mine ? " · Thuộc địa bàn của bạn" : ""}
            </p>
            <button
              className="sc-primary"
              disabled={!day || !area?.owner || area.owner === mine}
              onClick={() =>
                store(
                  () =>
                    proposeVisit(state, ctx.actor, customer, {
                      city,
                      ward,
                      job,
                      day,
                    }),
                  "Trình phiếu công trình liên miền #" + (state.version + 1),
                )
              }
            >
              Trình hỗ trợ công trình
            </button>
          </>
        ) : (
          <p>Chưa có khách được giao.</p>
        )}
        <h3>Phiếu hỗ trợ · {rows.length}</h3>
        {rows.map((v) => (
          <div key={v.id} className="sc-row">
            <span>
              #{v.id} · {v.customer} · {v.job} · {dn(v.day)}
              <small>
                {v.source} → {v.destination} · {v.city} {v.ward} · {v.stage}
              </small>
            </span>
            {review && v.stage === "Chờ duyệt" && (
              <div className="vk-tools">
                {[false, true].map((ok) => (
                  <button
                    key={String(ok)}
                    onClick={() =>
                      store(
                        () =>
                          decideVisit(
                            state,
                            ctx.actor,
                            v.id,
                            ok,
                            customers.find((c) => c.id === v.customer),
                          ),
                        (ok ? "Đã duyệt" : "Từ chối") +
                          " hỗ trợ công trình #" +
                          v.id,
                      )
                    }
                  >
                    {ok ? "Duyệt hỗ trợ" : "Từ chối"}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </article>
      <article>
        <div className="vk-bar">
          <h2>Phiếu đội địa phương được xem</h2>
          {review && (
            <select
              aria-label="Xem như Sale nhận việc"
              value={viewer}
              onChange={(e) => as(e.target.value)}
            >
              {sellers.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </select>
          )}
        </div>
        {incoming.map((v) => (
          <div key={v.id} className="sc-row">
            #{v.id} · {v.job} · {v.city} {v.ward} · {dn(v.day)}
          </div>
        ))}
        {!incoming.length && <p>Chưa có phiếu đã duyệt.</p>}
      </article>
    </>
  );
}
export function Territories(props: Props) {
  const { ctx, tab } = props,
    [err, warn] = useState("");
  const state = ctx.book.territories ?? territoryStart();
  const store: Panel["store"] = (op, label, after) => {
    try {
      const next = op();
      ctx.change({ ...ctx.book, territories: next }, label, undefined, () => {
        warn("");
        after?.();
      });
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không lưu được.");
    }
  };
  const p = { ...props, store, state };
  return (
    <>
      {err && (
        <p className="sc-warn" role="alert">
          {err}
        </p>
      )}
      {tab === "regional" && ["director", "admin"].includes(ctx.actor) && (
        <Permits {...p} />
      )}
      {tab === "projects" ? (
        <Projects {...p} />
      ) : (
        ctx.actor !== "admin" && <RegionPanel {...p} />
      )}
    </>
  );
}
