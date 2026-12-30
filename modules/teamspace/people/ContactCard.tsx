import { useState } from "react";
import {
  ArrowUpRight,
  Download,
  Search,
  ContactRound,
  ShieldCheck,
} from "lucide-react";
import { PersonImage } from "../../../shared/ui/PersonImage";
import { qrPath } from "../../../lib/group/qr";
import { cardText, photoOf, type Card } from "../logic/personal";
import { type Row, listedCards } from "../logic/directory";
import { fold } from "../logic/model";
import { Drawer } from "../Forms";
import { useDesk, initials } from "./Desk";
function makeCode(text: string) {
  try {
    return qrPath(text);
  } catch {
    return null;
  }
}
function QR({ content }: { content: string }) {
  const code = makeCode(content);
  return code ? (
    <svg
      style={{ width: 216, maxWidth: "100%", margin: "auto", display: "block" }}
      viewBox={"0 0 " + code.size + " " + code.size}
      role="img"
      aria-label="Mã QR danh thiếp"
      shapeRendering="crispEdges"
    >
      <rect width="100%" height="100%" fill="white" />
      <path d={code.path} fill="#081d36" />
    </svg>
  ) : (
    <p>
      Danh thiếp dài hơn sức chứa của mã QR. Giảm trường hiển thị hoặc tải tệp
      liên hệ.
    </p>
  );
}
export function MyCard({ p, close }: { p: Row; close: () => void }) {
  const { editor } = useDesk(),
    [external, switchMode] = useState(false),
    [email, include] = useState(false),
    [title, setTitle] = useState(false),
    [agree, confirm] = useState(false);
  const work =
    p.info.details?.emailStatus === "Đã cấp"
      ? (p.info.details.workEmail ?? "")
      : "";
  const contact = cardText(
    { name: p.name, title: p.title, email: work },
    email,
    title,
  );
  function reset() {
    confirm(false);
  }
  return (
    <Drawer title="Danh thiếp cá nhân" close={close} dirty={false} error="">
      <div className="ts-body pc-studio">
        <div className="pp-bar">
          {["Nội bộ", "Chia sẻ bên ngoài"].map((label, i) => (
            <button
              key={i}
              disabled={editor && !!i}
              className="pp-chip"
              aria-pressed={external === !!i}
              onClick={() => {
                switchMode(!!i);
                reset();
                include(false);
                setTitle(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {!external ? (
          <>
            <div className="pc-card">
              <div className="pc-face">
                <PersonImage token={photoOf(p, "avatar")?.file.key}>
                  {initials(p.name)}
                </PersonImage>
              </div>
              <div>
                <small>VINAKIN · {p.department}</small>
                <h2>{p.name}</h2>
                {p.title}
                <p>{work || "Chưa có email cơ quan"}</p>
              </div>
            </div>
            <p>
              Mã nội bộ chỉ chứa thông tin công việc hiển thị trên thẻ. Người
              quét có thể lưu liên hệ.
            </p>
            <QR
              content={cardText(
                { name: p.name, title: p.title, email: work },
                true,
                true,
              )}
            />
          </>
        ) : (
          <>
            <p className="pp-info">
              Chọn thông tin muốn đưa vào mã QR. Người đã quét hoặc tải danh
              thiếp có thể giữ bản sao. Không thể thu hồi các bản sao này.
            </p>
            <label className="pp-check">
              <input
                type="checkbox"
                checked={title}
                onChange={(e) => {
                  setTitle(e.target.checked);
                  reset();
                }}
              />{" "}
              Hiện chức danh
            </label>
            <label className="pp-check">
              <input
                type="checkbox"
                checked={email}
                disabled={!work}
                onChange={(e) => {
                  include(e.target.checked);
                  reset();
                }}
              />{" "}
              Hiện email cơ quan {work ? "" : "· Chưa cấp"}
            </label>
            <div className="pc-card">
              <div>
                <small>VINAKIN</small>
                <h2>{p.name}</h2>
                {title && <p>{p.title}</p>}
                {email && <p>{work}</p>}
              </div>
            </div>
            <label className="pp-check">
              <input
                type="checkbox"
                checked={agree}
                onChange={(e) => confirm(e.target.checked)}
              />{" "}
              Tôi đồng ý tạo danh thiếp với các mục vừa chọn
            </label>
            {agree && (
              <>
                <QR content={contact} />
                <button
                  className="ts-btn ts-main"
                  onClick={() => {
                    const a = document.createElement("a");
                    a.download = "VinaKIN.vcf";
                    a.href = URL.createObjectURL(
                      new Blob([contact], { type: "text/vcard;charset=utf-8" }),
                    );
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
                  }}
                >
                  <Download size={16} /> Tải danh thiếp
                </button>
              </>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}
export function Directory() {
  const { book, today, editor, go } = useDesk(),
    [q, type] = useState(""),
    [unit, filter] = useState(""),
    [page, next] = useState(0);
  const cards = listedCards(book, today);
  const items = cards.filter(
    (c) =>
      (!unit || unit === c.department) &&
      fold(
        [c.name, c.title, c.skills, c.department, c.languages, c.branch].join(
          " ",
        ),
      ).includes(fold(q)),
  );
  const last = Math.max(0, Math.ceil(items.length / 12) - 1),
    index = Math.min(last, page);
  function dates(c: Card) {
    const date = (s: string) => s.split("-").reverse().join("/");
    return [
      c.birthday && "Sinh nhật " + date(c.birthday),
      c.anniversary && "Ngày vào làm " + date(c.anniversary),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return (
    <section className="pp-box pc-studio">
      <div className="pp-bar">
        <label>
          <Search size={15} /> Tìm đồng nghiệp
          <input
            type="search"
            value={q}
            onChange={(e) => {
              type(e.target.value);
              next(0);
            }}
            placeholder="Tên, kỹ năng, chức danh…"
          />
        </label>
        <label>
          Phòng ban
          <select
            value={unit}
            onChange={(e) => {
              filter(e.target.value);
              next(0);
            }}
          >
            <option value="">Tất cả</option>
            {Array.from(new Set(cards.map((c) => c.department))).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <span>{items.length} người</span>
      </div>
      <p>
        Chỉ hiển thị đồng nghiệp đang làm việc đã bật chia sẻ. Ngày kỷ niệm hiển
        thị theo lựa chọn riêng.
      </p>
      {!items.length && (
        <button className="ts-btn" onClick={() => go({ tab: "personal" })}>
          <ContactRound size={16} />
          {!cards.length
            ? "Chưa có hồ sơ được chia sẻ · Mở hồ sơ cá nhân"
            : "Trở về hồ sơ cá nhân"}
        </button>
      )}
      <div className="pc-tiles">
        {items.slice(index * 12, index * 12 + 12).map((c) => (
          <article key={c.id}>
            <div className="pc-thumb">
              <PersonImage token={c.avatar}>{initials(c.name)}</PersonImage>
            </div>
            <h3>{c.name}</h3>
            <p>
              {c.title} · {c.department} · {c.branch}
            </p>
            <p>{[c.skills, c.languages].filter(Boolean).join(" · ")}</p>
            {c.email && <a href={"mailto:" + c.email}>{c.email}</a>}
            {c.extension && <p>Máy lẻ {c.extension}</p>}
            <small>{dates(c)}</small>
            {editor && (
              <button
                className="pp-link"
                onClick={() => go({ tab: "personal", person: c.id })}
              >
                Xem hồ sơ <ArrowUpRight size={14} />
              </button>
            )}
          </article>
        ))}
      </div>
      {last > 0 && (
        <div className="pp-bar">
          <button
            className="ts-btn"
            disabled={index === 0}
            onClick={() => next(index - 1)}
          >
            Trước
          </button>
          {index + 1} / {last + 1}
          <button
            className="ts-btn"
            disabled={index === last}
            onClick={() => next(index + 1)}
          >
            Sau
          </button>
        </div>
      )}
      <small>
        <ShieldCheck size={16} /> Danh bạ không hiển thị số cá nhân, địa chỉ
        nhà, hồ sơ gốc hay tệp dự án.
      </small>
    </section>
  );
}
