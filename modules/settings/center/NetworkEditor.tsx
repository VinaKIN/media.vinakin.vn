import { useState, type PointerEvent } from "react";
import { MapPin, Move, Plus, Settings2 } from "lucide-react";
import type { Context } from "../Center";
import { active, initialRegistry } from "../logic/registry";
import {
  differences,
  emptyNetwork,
  requiresApproval,
  saveSite,
  reviewSite,
  selectedSite,
  type Network,
  type Place,
} from "../logic/network";
import { Changes, Editor } from "./Editor";

function PlaceMarker({
  place,
  places,
  shape,
  update,
}: {
  place: Place;
  places: Place[];
  shape: string;
  update: (p: Place) => void;
}) {
  function move(e: PointerEvent<SVGSVGElement>) {
    const svg = e.currentTarget;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    update({
      ...place,
      x: Math.min(166, Math.max(8, Math.round(point.x))),
      y: Math.min(204, Math.max(8, Math.round(point.y))),
    });
  }
  return (
    <div className="net-position">
      <svg
        viewBox="0 0 174 212"
        aria-label="Kéo hoặc chạm để đặt điểm"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
        }}
      >
        <path className="sc-land" d={shape} />
        {places
          .filter((p) => p.id !== place.id)
          .map((p) => (
            <circle key={p.id} cx={p.x} cy={p.y} r={4} fill="var(--sc-bar)" />
          ))}
        <circle
          cx={place.x}
          cy={place.y}
          r={12}
          fill="var(--sc-alt)"
          opacity=".32"
        />
        <circle
          cx={place.x}
          cy={place.y}
          r={6}
          fill="var(--sc-alt)"
          stroke="white"
          strokeWidth="2"
        />
      </svg>
      <small>
        <Move size={14} /> Kéo chấm hoặc chạm để đặt điểm
      </small>
      <div>
        {(["x", "y"] as const).map((axis) => (
          <label key={axis}>
            {axis === "x" ? "Ngang" : "Dọc"}
            <input
              type="range"
              min="8"
              max={axis === "x" ? 166 : 204}
              value={place[axis]}
              onChange={(e) =>
                update({ ...place, [axis]: e.target.valueAsNumber })
              }
            />
          </label>
        ))}
      </div>
    </div>
  );
}

type Props = { ctx: Context; selected?: string; shape: string };
export function NetworkTools(p: Props) {
  const ctx = p.ctx;
  const [open, set] = useState(false);
  const admin = ctx.actor === "admin";
  const count = ctx.book.network?.pending.length ?? 0;
  if (!admin && ctx.actor !== "director") return null;
  return (
    <>
      <button type="button" className="net-action" onClick={() => set(true)}>
        <Settings2 size={16} />
        {admin ? "Chỉnh sơ đồ" : "Xem xét"}
        {count > 0 ? " · " + count : ""}
      </button>
      {open && <NetworkEditor {...p} close={() => set(false)} />}
    </>
  );
}
function NetworkEditor({
  ctx,
  shape,
  selected,
  close,
}: Props & { close: () => void }) {
  const { actor, book, change } = ctx;
  const admin = actor === "admin";
  const [state] = useState(() => book.network ?? emptyNetwork());
  const [current, select] = useState(() => selectedSite(state, selected));
  const [draft, edit] = useState(current);
  const [tab, pick] = useState<"edit" | "pending" | "history">(
    admin ? "edit" : "pending",
  );
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const units = active((book.registry ?? initialRegistry()).rows, "unit");
  const codes = units.map((x) => x.id);
  const unitName = (id: string) =>
    units.find((x) => x.id === id)?.name ||
    (id ? "Đơn vị ngừng dùng" : "Chưa gắn đơn vị");
  const dirty = differences(current, draft).length > 0;
  const approval = requiresApproval(current.id ? current : undefined, draft);
  const fields = (row: Place): string[] => [
    row.name,
    row.address,
    unitName(row.unit),
    row.x + " × " + row.y,
  ];
  const diff = (
    before: Place | undefined,
    after: Place,
  ): [string, string, string][] =>
    ["Tên điểm", "Địa chỉ", "Đơn vị", "Vị trí"].map((title, i) => [
      title,
      before ? fields(before)[i] : "",
      fields(after)[i],
    ]);
  function store(make: (time: string) => Network) {
    if (busy) return;
    try {
      if ((book.network?.version ?? 0) !== state.version)
        throw Error("Sơ đồ vừa đổi. Hãy mở lại để dùng phiên bản mới.");
      const network = make(new Date().toISOString());
      const record = network.history[0];
      lock(true);
      change(
        { ...book, network },
        record.action +
          " địa điểm · " +
          record.after.id +
          " · phiên bản " +
          network.version,
        undefined,
        close,
        (e) => {
          lock(false);
          warn(e);
        },
      );
    } catch (e) {
      warn(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Vui lòng kiểm tra thông tin địa điểm.",
      );
    }
  }
  function load(point: Place) {
    select(point);
    edit(point);
    warn("");
  }
  const pending = state.pending.some((p) => p.after.id === draft.id);
  return (
    <Editor
      title="Mạng lưới vận hành"
      close={close}
      dirty={dirty}
      error={error}
      submit={() => {
        if (admin && tab === "edit" && !pending)
          store((at) =>
            saveSite(state, draft, actor, state.version, at, codes),
          );
      }}
      buttons={
        admin && tab === "edit" ? (
          <button
            type="submit"
            disabled={busy || pending || !dirty}
            className="sc-primary"
          >
            {approval ? "Gửi Giám đốc duyệt" : "Lưu sơ đồ"}
          </button>
        ) : null
      }
    >
      <div className="net-panel">
        <nav className="vk-tabs" aria-label="Quản lý sơ đồ">
          {(["edit", "pending", "history"] as const)
            .filter((t) => admin || t !== "edit")
            .map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                disabled={dirty || busy}
                onClick={() => {
                  pick(t);
                  warn("");
                }}
              >
                {t === "edit"
                  ? "Địa điểm"
                  : t === "pending"
                    ? "Chờ duyệt · " + state.pending.length
                    : "Lịch sử"}
              </button>
            ))}
        </nav>
        {tab === "edit" && (
          <>
            <div className="net-choose">
              <select
                aria-label="Địa điểm cần sửa"
                disabled={dirty || busy}
                value={current.id}
                onChange={(e) => load(selectedSite(state, e.target.value))}
              >
                {state.sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                {!current.id && <option value="">Điểm mới</option>}
              </select>
              <button
                type="button"
                disabled={dirty || busy}
                onClick={() =>
                  load({
                    name: "",
                    address: "",
                    id: "",
                    showroom: false,
                    warehouse: false,
                    x: 64,
                    y: 80,
                    unit: "",
                  })
                }
              >
                <Plus size={16} />
                Thêm điểm
              </button>
              {dirty && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => load(current)}
                >
                  Hoàn tác
                </button>
              )}
            </div>
            <div className="net-fields">
              <fieldset disabled={pending || busy}>
                <small>
                  <MapPin size={15} />
                  {current.showroom
                    ? current.warehouse
                      ? "Showroom và kho"
                      : "Showroom"
                    : "Điểm phối hợp"}
                </small>
                <label>
                  Tên hiển thị
                  <input
                    required
                    maxLength={38}
                    value={draft.name}
                    onChange={(e) => edit({ ...draft, name: e.target.value })}
                  />
                </label>
                <label>
                  Địa chỉ mẫu
                  <input
                    maxLength={150}
                    value={draft.address}
                    onChange={(e) =>
                      edit({ ...draft, address: e.target.value })
                    }
                  />
                </label>
                <label>
                  Đơn vị phụ trách
                  <select
                    value={draft.unit}
                    onChange={(e) => edit({ ...draft, unit: e.target.value })}
                  >
                    <option value="">Chưa gắn đơn vị</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} · {u.id}
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  Điểm phối hợp không tạo kho, showroom hoặc cấp quyền dữ liệu.
                </small>
              </fieldset>
              <PlaceMarker
                shape={shape}
                place={draft}
                places={state.sites}
                update={(v) => {
                  if (!pending && !busy) edit(v);
                }}
              />
            </div>
            {pending ? (
              <p>Điểm này đang chờ Giám đốc duyệt.</p>
            ) : (
              dirty && (
                <>
                  <Changes
                    pairs={diff(current.id ? current : undefined, draft)}
                  />
                  <p>
                    {approval
                      ? "Giữ sơ đồ hiện tại đến khi được duyệt."
                      : "Áp dụng cho Tổng quan, Doanh nghiệp và Tổ chức."}
                  </p>
                </>
              )
            )}
          </>
        )}
        {tab === "pending" &&
          (!state.pending.length ? (
            <p>Không có đề nghị chờ duyệt.</p>
          ) : (
            state.pending.map((p) => (
              <section key={p.rev}>
                <b>
                  {p.after.name} ·{" "}
                  {p.before ? "Đổi phân công" : "Thêm điểm phối hợp"}
                </b>
                <Changes pairs={diff(p.before, p.after)} />
                {!admin && (
                  <div className="net-choose">
                    {[false, true].map((ok) => (
                      <button
                        type="button"
                        key={String(ok)}
                        disabled={busy}
                        className={ok ? "sc-primary" : ""}
                        onClick={() =>
                          store((at) =>
                            reviewSite(
                              state,
                              p.rev,
                              actor,
                              state.version,
                              ok,
                              at,
                              codes,
                            ),
                          )
                        }
                      >
                        {ok ? "Duyệt địa điểm" : "Từ chối"}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ))
          ))}
        {tab === "history" &&
          (!state.history.length ? (
            <p>Chưa có chỉnh sửa sơ đồ.</p>
          ) : (
            state.history.map((h) => (
              <details key={h.rev}>
                <summary>
                  v{h.rev} · {h.action} · {h.after.name}
                </summary>
                <small>
                  {h.by === "admin" ? "Quản trị hệ thống" : "Giám đốc"} ·{" "}
                  {new Date(h.at).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}
                </small>
                <Changes pairs={diff(h.before, h.after)} />
                {admin && h.before && ["Duyệt", "Lưu"].includes(h.action) && (
                  <button
                    type="button"
                    onClick={() => {
                      const now = selectedSite(state, h.after.id);
                      load(now);
                      edit(h.before!);
                      pick("edit");
                    }}
                  >
                    Xem trước khi khôi phục
                  </button>
                )}
              </details>
            ))
          ))}
      </div>
    </Editor>
  );
}
