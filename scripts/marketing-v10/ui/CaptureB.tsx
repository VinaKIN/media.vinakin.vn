import { useState, useEffect, useRef } from "react";
import { CloudUpload, WifiOff, UserPlus, CheckCircle2 } from "lucide-react";
import { segments, sources, touch, type Capture } from "../life";
import {
  empty,
  roleOf,
  seller,
  wards,
  switchSeat,
  type Seat,
  type Ticket,
} from "../operations";
import { products, regions } from "./logic";
import { goodEmail, goodPhone } from "./imports/logic";
import {
  flush,
  queuePacket,
  readDraft,
  saveDraft,
  pendingFor,
  trial,
  roomKey,
  review,
} from "./field";
const blank: Capture = {
  op: "capture",
  device: "desktop",
  source: "Sale tự tìm",
  name: "",
  phone: "",
  email: "",
  brand: "GERTIO",
  segment: "Đại lý",
  place: { ...empty, kind: "Điểm kinh doanh" },
  request: false,
  ads: false,
  channels: [],
  proof: "",
  expected: "",
  interest: "",
  note: "",
};
export function OfflineEntry() {
  const [error, report] = useState("");
  const seat = switchSeat.safeParse({
    seat: localStorage.getItem(roomKey + "last"),
  });
  if (!navigator.onLine && seat.success && roleOf(seat.data.seat) === "Sale")
    return (
      <div className="mkt mkt11">
        <main>
          <CaptureB
            seat={seat.data.seat}
            rows={[]}
            refresh={() => location.reload()}
          />
        </main>
      </div>
    );
  return (
    <div className="mkt mkt11">
      <main>
        <form
          className="bview bpanel"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await review("/login", {
                code: new FormData(e.currentTarget).get("code"),
              });
              location.replace("/sale-b#capture");
              location.reload();
            } catch {
              report("Kiểm tra kết nối và mã của phòng thử.");
            }
          }}
        >
          <h2>VinaKIN · Ghi nhận khách</h2>
          <p>Phiên Sale trên thiết bị thử</p>
          <input
            aria-label="Mã phòng thử"
            placeholder="Mã phòng thử"
            type="password"
            name="code"
            required
          />
          <button className="bmain">Mở phiên Sale</button>
          <button type="button" onClick={() => location.reload()}>
            Thử kết nối lại
          </button>
          <p role="alert">{error}</p>
        </form>
      </main>
    </div>
  );
}
const different = (v: Capture) => JSON.stringify(v) !== JSON.stringify(blank);
export function CaptureB({
  seat,
  rows,
  refresh,
}: {
  seat: Seat;
  rows: Ticket[];
  refresh: () => void;
}) {
  const [v, set] = useState<Capture>(() => readDraft(seat) ?? blank);
  const [pending, update] = useState(() => pendingFor(seat));
  const [online, network] = useState(navigator.onLine);
  const [notice, message] = useState(""),
    [busy, lock] = useState(false);
  const running = useRef(false);
  const change = (part: Partial<Capture>) => set({ ...v, ...part });
  const place = (part: Partial<Capture["place"]>) =>
    change({ place: { ...v.place, ...part } });
  const send = async (value?: Capture) => {
    if (running.current) return;
    running.current = true;
    lock(true);
    try {
      if (value) {
        if (
          !value.name.trim() ||
          !(value.email || value.phone) ||
          (value.email && !goodEmail(value.email)) ||
          (value.phone && !goodPhone(value.phone))
        )
          return message(
            "Cần tên và ít nhất một số điện thoại hoặc email hợp lệ.",
          );
        if ((value.ads || value.channels.length) && !value.proof.trim())
          return message("Ghi lại căn cứ đồng ý trước khi tiếp tục.");
        if (
          value.channels.some((c) =>
            c === "Email" ? !value.email : !value.phone,
          )
        )
          return message("Thiếu thông tin liên hệ cho kênh đã chọn.");
        queuePacket(seat, {
          key: crypto.randomUUID(),
          cmd: {
            ...value,
            device: matchMedia("(max-width: 768px), (pointer: coarse)").matches
              ? "mobile"
              : "desktop",
          },
        });
        set(blank);
        saveDraft(seat);
      }
      if (trial && !navigator.onLine)
        return message("Đã xếp hàng trên thiết bị. Chưa có biên nhận.");
      const n = await flush(seat);
      message(
        n
          ? (trial ? "Máy chủ đã nhận" : "Đã nhận trên máy này") +
              " · " +
              n +
              " lượt. Kiểm tra phân luồng tại Tiếp nhận dữ liệu."
          : "Không còn lượt chờ.",
      );
      refresh();
    } catch {
      message(
        "Chưa xác nhận. Kiểm tra hàng chờ, dung lượng và kết nối rồi gửi lại.",
      );
    } finally {
      lock(false);
      running.current = false;
      update(pendingFor(seat));
    }
  };
  useEffect(() => {
    const check = () => {
      network(navigator.onLine);
      update(pendingFor(seat));
    };
    const id = setInterval(check, 2000);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, [seat]);
  function input(
    label: string,
    k: "name" | "email" | "phone" | "interest" | "note" | "expected" | "proof",
    type = "text",
  ) {
    return (
      <label>
        {label}
        <input
          type={type}
          value={v[k]}
          maxLength={240}
          onChange={(e) => change({ [k]: e.target.value })}
        />
      </label>
    );
  }
  function choice(
    label: string,
    items: readonly string[],
    value: string,
    onPick: (key: string) => void,
  ) {
    return (
      <label>
        {label}
        <select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)}>
          {items.map((x) => (
            <option value={x} key={x}>
              {x || "Chưa xác định"}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const known = [...new Map(rows.map((t) => [t.contactId, t])).values()];
  return (
    <div className="bview vx">
      <section className="bpanel">
        <div className="bline">
          <h2>
            <UserPlus /> Ghi nhận khách
          </h2>
          <small>
            {seller(seat)} ·{" "}
            {trial
              ? online
                ? "Phòng thử liên thông"
                : "Ngoại tuyến"
              : "Lưu cục bộ"}
          </small>
        </div>
        <p>
          Nhập khách mới hoặc chọn khách đã có để ghi thêm nhu cầu. Chỉ dùng
          thông tin giả định.
          {!trial && " Dữ liệu chỉ lưu trên trình duyệt này. Mở Marketing B trên cùng trình duyệt để kiểm tra."}
        </p>
        <div className="bfilters">
          {!online && <WifiOff />}
          <strong>{pending.length} lượt chờ đồng bộ</strong>
          {!!pending.length && (
            <button disabled={busy} onClick={() => void send()}>
              Thử lại
            </button>
          )}
        </div>
        {pending.map((p) => (
          <small key={p.key}>
            {p.cmd.name} · {p.cmd.brand} · {p.key.slice(0, 8)}
          </small>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(v);
          }}
        >
          <div className="vxFields">
            <label>
              Khách hiện có
              <select
                value=""
                onChange={(e) => {
                  const t = known.find((x) => x.id === e.target.value);
                  if (t)
                    set({
                      ...blank,
                      name: t.name,
                      phone: t.intake?.phone ?? "",
                      email: t.intake?.email ?? "",
                      brand: t.brand,
                      place: t.place,
                    });
                }}
              >
                <option value="">Chọn để điền thông tin</option>
                {known.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.contactId}
                  </option>
                ))}
              </select>
            </label>
            {input("Họ tên / doanh nghiệp", "name")}
            {input("Điện thoại", "phone", "tel")}
            {input("Email liên hệ", "email", "email")}
            {choice("Đối tượng", segments, v.segment, (x) =>
              change({
                segment: segments.find((t) => t === x) ?? "Đại lý",
                place: {
                  ...v.place,
                  kind: x === "Đại lý" ? "Điểm kinh doanh" : "Công trình",
                },
              }),
            )}
            {choice("Nguồn tìm khách", sources, v.source, (x) =>
              change({ source: sources.find((t) => t === x) ?? "Sale tự tìm" }),
            )}
            {choice("Thương hiệu", products, v.brand, (x) =>
              change({ brand: x }),
            )}
            {input("Sản phẩm và nhu cầu", "interest")}
            <label>
              {v.place.kind}
              <input
                value={v.place.project}
                maxLength={240}
                onChange={(e) => place({ project: e.target.value })}
              />
            </label>
            {input("Ngày dự kiến", "expected", "date")}
            {choice("Tỉnh / thành", ["", ...regions], v.place.region, (x) =>
              place({ region: x, ward: "" }),
            )}
            <label>
              Xã / phường
              <input
                list="wards-b"
                maxLength={100}
                value={v.place.ward}
                onChange={(e) => place({ ward: e.target.value })}
              />
              <datalist id="wards-b">
                {Object.keys(wards[v.place.region] ?? {}).map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </datalist>
            </label>
            {input("Ghi chú cho Marketing", "note")}
            {input("Căn cứ đồng ý nhận tin", "proof")}
          </div>
          <h3>Khách đồng ý nhận tiếp thị qua</h3>
          <div className="bfilters">
            {touch.map((c) => (
              <label key={c}>
                <input
                  type="checkbox"
                  checked={v.channels.includes(c)}
                  onChange={(e) =>
                    change({
                      channels: e.target.checked
                        ? [...v.channels, c]
                        : v.channels.filter((x) => x !== c),
                    })
                  }
                />
                {c}
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={v.ads}
                onChange={(e) => change({ ads: e.target.checked })}
              />
              Quảng cáo tiếp thị lại
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              checked={v.request}
              onChange={(e) => change({ request: e.target.checked })}
            />
            Nhờ Marketing chăm sóc
          </label>
          <div className="vxFoot">
            <div role="status">{notice}</div>
            <div className="bfilters">
              <button
                type="button"
                disabled={!different(v)}
                onClick={() => {
                  try {
                    saveDraft(seat, v);
                    message("Đã lưu nháp trên thiết bị");
                  } catch {
                    message("Không lưu được nháp.");
                  }
                }}
              >
                <CheckCircle2 /> Lưu nháp
              </button>
              <button
                type="submit"
                disabled={busy || !v.name.trim()}
                className="bmain"
              >
                <CloudUpload />
                Ghi nhận
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
