import { NetworkMap } from "./NetworkMap";
import { selectedSite } from "../logic/network";
import { active, initialRegistry } from "../logic/registry";
import {
  BadgePercent,
  HandCoins,
  Warehouse as Depot,
  Truck,
  ReceiptText,
  Store,
  Network,
} from "lucide-react";
import { useRef, useState } from "react";
import {
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronDown,
  MapPin,
  ScanLine,
} from "lucide-react";
import { qrPath } from "../../../lib/group/qr";
import { access, actors, cutting, type Actor } from "../logic/control";
import type { Context } from "../Center";

export function Warehouse({ book, actor }: Context) {
  const [length, edit] = useState(5800),
    [held, hold] = useState(false),
    [freight, confirm] = useState(false),
    [priority, sort] = useState("Hao hụt"),
    [scan, type] = useState("SG-01");
  const list = cutting(book.config, length, held, freight);
  const possible = list
    .filter((b) => b.ok)
    .sort((a, b) =>
      priority === "Hao hụt" ? a.left - b.left : a.days - b.days,
    );
  const b = list.find((x) =>
    [x.code, x.code + "-D"].includes(scan.toUpperCase().trim()),
  );
  const qr = b && qrPath(b.code + (b.left > 0 && b.ok ? "-D" : ""));
  return (
    <>
      <article>
        <h2>
          <Box size={19} /> Cắt nhôm và hẹn giao
        </h2>
        <p>AL-A · Nhôm hệ A, xám · Giao đến Đà Nẵng · Kiểm kê mẫu lúc 08:00</p>
        <div className="sc-fields">
          <label>
            Đoạn liền (mm)
            <input
              type="number"
              min="1"
              max="12000"
              value={length || ""}
              onChange={(e) => edit(Number(e.target.value))}
            />
          </label>
          <label>
            Ưu tiên
            <select value={priority} onChange={(e) => sort(e.target.value)}>
              <option>Hao hụt</option>
              <option>Giao sớm</option>
            </select>
          </label>
        </div>
        <div className="sc-actions">
          <label>
            <input
              type="checkbox"
              checked={held}
              onChange={(e) => hold(e.target.checked)}
            />{" "}
            Cây SG-01 đã giữ
          </label>
          <label>
            <input
              type="checkbox"
              checked={freight}
              onChange={(e) => confirm(e.target.checked)}
            />{" "}
            Đã có lịch xe và cước
          </label>
        </div>
        {list.map((x) => (
          <button key={x.code} className="sc-row" onClick={() => type(x.code)}>
            <MapPin size={18} />
            <span>
              {x.place} · {x.code} · {x.length} mm
              <small>
                {x.status}{" "}
                {x.left >= 0 && length > 0
                  ? " · Hao " + x.loss + " mm · Dư " + x.left + " mm"
                  : ""}
              </small>
            </span>
            <ArrowRight size={15} />
          </button>
        ))}
        <p className={possible.length ? "sc-ok" : "sc-warn"}>
          {possible.length
            ? "Đề xuất " +
              possible[0].code +
              " · Dự kiến " +
              possible[0].days +
              " ngày sau xác nhận kho."
            : "Chưa thể hẹn giao. Kiểm tra cây liền chưa giữ, cước và lịch xe."}
        </p>
        <small>
          Chỉ mô phỏng. Báo giá chưa giữ hàng, kho cần xác nhận trước khi cắt.
        </small>
      </article>
      <article>
        <h2>
          <ScanLine size={18} /> Truy xuất lô và đoạn dư
        </h2>
        <label>
          Mã cây hoặc đoạn dư mẫu
          <input
            value={scan}
            onChange={(e) => type(e.target.value)}
            maxLength={40}
          />
        </label>
        {b &&
        qr &&
        (!scan.trim().toUpperCase().endsWith("-D") || (b.ok && b.left > 0)) ? (
          <div className="sc-trace">
            <svg
              viewBox={"0 0 " + qr.size + " " + qr.size}
              role="img"
              aria-label="QR truy xuất mã mẫu"
            >
              <path d={qr.path} />
            </svg>
            <div>
              <strong>
                {b.ok && b.left > 0
                  ? b.code + "-D · Đoạn dư " + b.left + " mm"
                  : b.code}
              </strong>
              <p>
                {b.lot} → {b.code} → {b.place}
              </p>
              <p>
                Container {b.lot.slice(-1)} ·{" "}
                {b.lot === "LO-B" ? "Đủ CO/CQ" : "Chờ CQ"}
              </p>
              {b.ok && (
                <p>
                  Dự kiến xuất mẫu PX-{b.code} → Công trình ĐN · Chờ xác nhận
                  giao để theo dõi bảo hành.
                </p>
              )}
              {(actor === "finance" || actor === "director") && (
                <details>
                  <summary>Ước tính nhập khẩu</summary>
                  <Cost />
                </details>
              )}
            </div>
          </div>
        ) : (
          <p>Không tìm thấy mã phù hợp với phương án hiện tại.</p>
        )}
      </article>
    </>
  );
}
function Cost() {
  const [rate, set] = useState(25000),
    [cost, fee] = useState(500000);
  return (
    <>
      <div className="sc-fields">
        <label>
          Tỷ giá mẫu
          <input
            type="number"
            min="1"
            value={rate}
            onChange={(e) => set(+e.target.value)}
          />
        </label>
        <label>
          Chi phí chung (đ)
          <input
            type="number"
            min="0"
            value={cost}
            onChange={(e) => fee(+e.target.value)}
          />
        </label>
      </div>
      <p>
        100 USD × tỷ giá + chi phí ·{" "}
        {rate > 0 && cost >= 0
          ? (rate * 100 + cost).toLocaleString("vi-VN") + " đ"
          : "Kiểm tra lại số liệu"}
      </p>
    </>
  );
}
export function Entitlements({ book, actor }: Context) {
  const [who, set] = useState<Actor>(actor),
    [action, select] = useState("Xuất"),
    [within, scope] = useState(true),
    [member, join] = useState(true),
    [kind, record] = useState("Khách hàng");
  const result = access(who, !!book.config.team, action, within, member);
  return (
    <article>
      <h2>Thử quyền tại từng nút</h2>
      <p>
        Chỉ mô phỏng một vai trò tại một thời điểm. Kết quả không cấp quyền cho
        tài khoản.
      </p>
      <div className="sc-fields">
        <label>
          Vai trò kiểm tra
          <select value={who} onChange={(e) => set(e.target.value as Actor)}>
            {Object.entries(actors).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Hồ sơ
          <select value={kind} onChange={(e) => record(e.target.value)}>
            <option>Khách hàng</option>
            <option>Đơn hàng</option>
            <option>Báo giá</option>
          </select>
        </label>
        <label>
          Thao tác
          <select value={action} onChange={(e) => select(e.target.value)}>
            {["Xem", "Xuất", "Giá vốn", "Duyệt"].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="sc-actions">
        <label>
          <input
            type="checkbox"
            checked={within}
            onChange={(e) => scope(e.target.checked)}
          />{" "}
          Trong phạm vi phụ trách
        </label>
        <label>
          <input
            type="checkbox"
            checked={member}
            onChange={(e) => join(e.target.checked)}
          />{" "}
          Còn thuộc nhóm
        </label>
      </div>
      <p className={result.startsWith("Chặn") ? "sc-warn" : "sc-ok"}>
        {kind} · {action} · {result}
      </p>
      <p>
        Nguồn quyền ·{" "}
        {who === "director" ? "Vai trò công ty" : "Nhóm " + actors[who]} ·{" "}
        {member ? "Còn hiệu lực" : "Đã rời nhóm"}
      </p>
      <small>
        Không cộng quyền kiêm nhiệm. Duyệt thực tế còn phải kiểm tra cấp, người
        lập và người trình.
      </small>
    </article>
  );
}
export function Organisation(ctx: Context & {siteId?:string}) {
  const {portable,actor,change,book,siteId}=ctx;
  const entry = selectedSite(book.network,siteId);
  const unit=active((book.registry??initialRegistry()).rows,"unit").find(x=>x.id===entry.unit);
  const site = entry.name;
  const heading = useRef<HTMLHeadingElement>(null);
  const [next, to] = useState("NV-02");
  return (
    <div className="sc-overgrid">
      <article>
        <h2 ref={heading} tabIndex={-1}>
          <Network size={20} /> Cơ cấu tại {site}
        </h2>
        {entry.address&&<p>{entry.address}</p>}
        {entry.unit&&<p>Đơn vị phụ trách · {unit?.name??"Cần đối chiếu lại đơn vị"}</p>}
        <div className="sc-tree">
          <b>VinaKIN</b>
          <div>
            <span>
              <Store size={18} /> {entry.showroom?"Showroom":"Điểm phối hợp"} {site}
            </span>
            {entry.warehouse && (
              <span>
                <Depot size={18} /> Kho {site}
              </span>
            )}
          </div>
        </div>
        {entry.showroom && <details open>
          <summary>Đội kinh doanh · {site}</summary>
          <div className="sc-tree">
            <b>Quản lý</b>
            <div>
              {["NV-01", "NV-02", "NV-03"].map((code) => (
                <span key={code}>{code}</span>
              ))}
            </div>
          </div>
          {["manager", "director"].includes(actor) && (
            <>
              <label>
                Bàn giao mẫu từ NV-01 cho
                <select value={next} onChange={(e) => to(e.target.value)}>
                  <option>NV-02</option>
                  <option>NV-03</option>
                </select>
              </label>
              <p>
                Chuyển khách, việc và đơn đang mở sau xác nhận. Giữ doanh số
                lịch sử. Khóa tài khoản khi nghỉ việc.
              </p>
              <button
                onClick={() =>
                  change(
                    book,
                    "Đề nghị bàn giao mẫu tại " + site + " · NV-01 → " + next,
                  )
                }
              >
                Ghi đề nghị vào nhật ký
              </button>
            </>
          )}
        </details>}
        <p>
          Thông tin nhân sự giữ hồ sơ gốc. Chỉ đối chiếu bằng mã đã xác minh.
        </p>
        <a className="sc-primary" href={portable ? "people.html" : "/people"}>
          Thông tin nhân sự <ArrowRight size={16} />
        </a>
      </article>
      <NetworkMap
        ctx={ctx}
        selected={entry.id}
        onReselect={() => {
          heading.current?.focus({ preventScroll: true });
          heading.current?.scrollIntoView({ block: "center" });
        }}
      />
    </div>
  );
}
export function Pipeline({ portable, actor, go }: Context) {
  const [stage, select] = useState("Công nợ"),
    [delegate, assign] = useState(false),
    [hours, set] = useState(21);
  const steps = ["Giá", "Công nợ", "Xuất kho", "Giao đủ", "Thu tiền"];
  const i = steps.indexOf(stage);
  const owners = [
    "Quản lý kinh doanh",
    "Kế toán",
    "Kho",
    "Bộ phận giao hàng",
    "Kế toán",
  ];
  const person = owners[i];
  return (
    <>
      <article>
        <h2>Đơn mẫu ĐH-01 · Công trình ĐN</h2>
        <div
          className="sc-flow"
          role="group"
          aria-label="Các bước xử lý đơn hàng"
        >
          {steps.map((s, j) => {
            const Icon = [BadgePercent, ReceiptText, Depot, Truck, HandCoins][
              j
            ];
            return (
              <button
                key={s}
                aria-pressed={stage === s}
                onClick={() => select(s)}
              >
                <Icon size={21} />
                <span>
                  {j + 1}. {s}
                  <small>{owners[j]}</small>
                </span>
              </button>
            );
          })}
        </div>
        <p className="sc-tip" aria-live="polite">
          Điều kiện đang kiểm tra ·{" "}
          {
            [
              "Giá sàn và chiết khấu",
              "Kiểm tra trước xuất và duyệt ngoại lệ",
              "Đúng mã, lô và quy cách",
              "Biên bản giao đủ và duyệt doanh số",
              "Xác nhận tiền trước khi tính hoa hồng",
            ][i]
          }
        </p>
        <div className="sc-fields">
          <label>
            Giờ xử lý sau khi trừ thời gian tạm dừng
            <input
              type="number"
              min="0"
              value={hours}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
        </div>
        <label>
          <input
            type="checkbox"
            checked={delegate}
            onChange={(e) => assign(e.target.checked)}
          />{" "}
          Có ủy quyền hợp lệ cùng cấp
        </label>
        <p className="sc-warn">
          {hours < 0
            ? "Kiểm tra số giờ"
            : hours >= 24
              ? "Đến hạn chuyển cấp"
              : hours >= 20
                ? "Nhắc trước hạn"
                : "Đang xử lý"}{" "}
          · {person}
          {delegate ? " được ủy quyền" : ""}
        </p>
        <p>Đổi người xử lý vẫn giữ một phiếu và các bước duyệt bắt buộc.</p>
        <div className="sc-actions">
          <button onClick={() => go(i === 2 ? "catalog" : "sales")}>
            Kiểm tra điều kiện
          </button>
          {["director", "manager"].includes(actor) && (
            <a
              className="sc-primary"
              href={
                (portable ? "workflow.html" : "/workflow") + "?tab=automation"
              }
            >
              Thiết kế luồng <ArrowRight size={16} />
            </a>
          )}
        </div>
      </article>
    </>
  );
}
export function Connections({ book, actor, change }: Context) {
  return (
    <article>
      <h2>Trạng thái mô phỏng</h2>
      <p>
        VinaKIN giữ dữ liệu gốc. Không gửi yêu cầu mạng hoặc lưu khóa kết nối.
      </p>
      {[
        "MISA · Đối chiếu chứng từ",
        "Website · Nguồn khách",
        "Email · Thông báo",
        "Marketing · Chiến dịch",
      ].map((service) => {
        const last = book.journal.find((x) => x.text.endsWith(service));
        return (
          <div className="sc-row" key={service}>
            <span>
              {service}
              <small>
                {last
                  ? "Đã thử cục bộ · " +
                    new Date(last.at).toLocaleString("vi-VN")
                  : "Chưa kết nối"}
              </small>
            </span>
            {["director", "admin"].includes(actor) && (
              <button
                onClick={() =>
                  change(book, "Đã kiểm tra cấu hình mẫu " + service)
                }
              >
                Thử mẫu
              </button>
            )}
          </div>
        );
      })}
    </article>
  );
}
export function Assistant({ book, go, actor }: Context) {
  const prompts = [
    [
      "Vì sao chưa thể hẹn giao?",
      "Thiếu cây liền hoặc lịch xe, cước chưa xác nhận. Mở phương án cắt để tìm đúng cây.",
      "catalog",
    ],
    [
      "Ai duyệt công nợ?",
      "Khi vượt " +
        book.config.credit +
        "% hoặc quá " +
        book.config.days +
        " ngày, mô phỏng chuyển Giám đốc. Kế toán kiểm tra trước xuất.",
      "sales",
    ],
    [
      "Vì sao không xuất được dữ liệu?",
      "Kiểm tra quyền của vai trò " +
        actors[actor] +
        ", phạm vi đội và tình trạng thành viên.",
      "roles",
    ],
    [
      "Làm sao xử lý lỗi Excel?",
      "Xem dòng lỗi, đổi mã trùng, sau đó chỉ nhập lại các dòng chưa ghi.",
      "data",
    ],
  ];
  return (
    <article>
      <h2>Trợ lý AI · Hướng dẫn mẫu</h2>
      <p>
        Gợi ý theo quy tắc tại máy. Không gửi dữ liệu ra ngoài, không tự duyệt
        hoặc sửa hồ sơ.
      </p>
      {prompts.map(([question, answer, tab]) => (
        <details key={tab}>
          <summary>
            {question} <ChevronDown size={16} />
          </summary>
          <p>{answer}</p>
          <button onClick={() => go(tab)}>
            <CheckCircle2 size={15} />
            Mở mục kiểm tra
          </button>
        </details>
      ))}
    </article>
  );
}
