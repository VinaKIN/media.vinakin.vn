import { useRef, useState, type ReactNode } from "react";
import { readTemplate, packTemplate, maxBytes } from "./templates";
import {
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  Copy,
  Trash2,
  Plus,
  Smartphone,
  Monitor,
  GripVertical,
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Download,
  Eye,
  Save,
  Columns2,
  ChevronRight,
  Image as ImageIcon,
} from "lucide-react";
import { categories, brands, preview, type Lead } from "./logic";
import {
  type Art,
  type Block,
  type Kind,
  block,
  kinds,
  designError,
  moveBlock,
  safeUrl,
} from "./studio";
declare const LOGO: string;
function upload(
  file: File,
  apply: (data: string) => void,
  fail: (s: string) => void,
) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 2000000
  )
    return fail("Chọn ảnh JPG, PNG hoặc WebP tối đa 2 MB.");
  const reader = new FileReader();
  reader.onerror = () => fail("Không đọc được ảnh.");
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => fail("Ảnh không hợp lệ.");
    img.onload = () => {
      if (img.width * img.height > 24000000)
        return fail("Hãy giảm kích thước ảnh.");
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(1400, img.width);
      canvas.height = Math.max(
        1,
        Math.round((img.height * canvas.width) / img.width),
      );
      const ctx = canvas.getContext("2d");
      if (!ctx) return fail("Trình duyệt chưa hỗ trợ xử lý ảnh.");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      apply(canvas.toDataURL("image/webp", 0.85));
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
}
function download(el: HTMLElement) {
  const doc = el.cloneNode(true);
  if (!(doc instanceof HTMLElement)) return;
  doc.querySelectorAll("[role=status]").forEach((n) => n.remove());
  doc.querySelectorAll("[data-url]").forEach((n) => {
    const url = n.getAttribute("data-url");
    if (url && safeUrl(url)) {
      const a = document.createElement("a");
      a.href = url;
      a.rel = "noreferrer noopener";
      a.target = "_blank";
      a.style.cssText = n.getAttribute("style") || "";
      a.textContent = n.textContent;
      n.replaceWith(a);
    }
  });
  doc
    .querySelectorAll("button,input,select,textarea")
    .forEach((n) => n.setAttribute("disabled", ""));
  const source =
    '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; img-src data:; form-action &apos;none&apos;; base-uri &apos;none&apos;"><title>VinaKIN · Bản xem trước</title><style>*{box-sizing:border-box}body{margin:20px auto;max-width:720px;font:16px/1.55 Arial;background:#eff3fa}article{background:white}button,input{display:block;margin:10px 0;padding:10px}footer{padding:18px;text-align:center;color:#52657d}@media(max-width:520px){section{display:block!important;width:100%!important}}</style><article>' +
    doc.innerHTML +
    "</article><footer>Bản xem trước · Không thu dữ liệu hoặc gửi thư</footer></html>";
  const url = URL.createObjectURL(
    new Blob([source], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "VinaKIN-Xem-truoc.html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function Artwork({
  art,
  person,
  footer,
  form,
  select,
  index,
  move,
  narrow = false,
}: {
  art: Art;
  person?: Lead;
  footer?: string;
  form?: ReactNode;
  select?: (i: number) => void;
  index?: number;
  move?: (from: number, to: number) => void;
  narrow?: boolean;
}) {
  const dragging = useRef<number | null>(null);
  const [clicks, tally] = useState<Record<number, number>>({});
  return (
    <div
      style={{
        background: "white",
        color: "#11294a",
        overflowWrap: "anywhere",
        fontSize: 0,
      }}
    >
      {art.blocks.map((b, i) => {
        const content = preview(b.text, person);
        const pad = b.spacing.map((n) => n + "px").join(" ");
        const actionStyle = {
          background: b.bg,
          color: b.color,
          display: "inline-block",
          borderRadius: b.radius,
          padding: "12px 24px",
          font: "inherit",
          textDecoration: b.underline ? "underline" : "none",
          maxWidth: "100%",
        };
        return (
          <section
            key={i}
            role={select ? "button" : undefined}
            aria-label={
              select ? "Chỉnh " + kinds[b.kind] + " " + (i + 1) : undefined
            }
            aria-pressed={select ? index === i : undefined}
            tabIndex={select ? 0 : undefined}
            className={select ? "canvasBlock" : ""}
            onClick={() => select?.(i)}
            onKeyDown={(e) => {
              if (select && ["Enter", " "].includes(e.key)) {
                e.preventDefault();
                select(i);
              }
            }}
            draggable={!!move}
            onDragStart={(e) => {
              dragging.current = i;
              e.dataTransfer.setData("text/plain", String(i));
            }}
            onDragOver={(e) => {
              if (move) e.preventDefault();
            }}
            onDragEnd={() => (dragging.current = null)}
            onDrop={(e) => {
              e.preventDefault();
              if (dragging.current !== null) move?.(dragging.current, i);
              dragging.current = null;
            }}
            style={{
              boxSizing: "border-box",
              display: "inline-block",
              verticalAlign: "middle",
              width: b.columns && !narrow ? "50%" : "100%",
              padding: pad,
              textAlign: b.align,
              fontFamily: b.font,
              fontWeight: b.bold ? 700 : 400,
              fontStyle: b.italic ? "italic" : "normal",
              fontSize: b.size,
              lineHeight: b.kind === "hero" ? 1.22 : 1.5,
              whiteSpace: "pre-line",
              color: b.color,
              textDecoration: b.underline ? "underline" : "none",
              background: b.kind === "button" ? "#fff" : b.bg,
            }}
          >
            {b.kind === "logo" ? (
              <span
                style={{ display: "inline-flex", alignItems: "center", gap: 9 }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 32,
                    height: 32,
                    background: "center / contain no-repeat url(" + LOGO + ")",
                  }}
                />
                {content}
              </span>
            ) : b.kind === "hero" ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  minHeight: 158,
                  gap: 10,
                  textAlign: b.align,
                }}
              >
                <span style={{ flex: 1 }}>{content}</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 118 146"
                  style={{ width: "34%", height: "auto", maxWidth: 190 }}
                >
                  <path
                    d="M4 46 72 7l40 17v111H4Z"
                    fill="#6994bf"
                    opacity=".55"
                  />
                  <path d="M72 7v128h40V24Z" fill="#acd7ff" opacity=".6" />
                  <path
                    d="m5 45 67-38 40 17v111H5zM72 7v128M38 26v109M92 15v120M5 90l67-28 40 13M5 116l67-20 40 9"
                    fill="none"
                    stroke="white"
                    strokeWidth="2"
                  />
                  <path
                    d="m14 54 15-8m-15 18 10-5"
                    stroke="#ffe0a2"
                    strokeWidth="3"
                  />
                </svg>
              </div>
            ) : b.kind === "picture" ? (
              b.image ? (
                <picture>
                  <img
                    loading="lazy"
                    decoding="async"
                    alt={content}
                    style={{ maxWidth: "100%", borderRadius: b.radius }}
                    src={b.image}
                  />
                </picture>
              ) : (
                <span>Chọn ảnh từ máy</span>
              )
            ) : b.kind === "button" ? (
              select ? (
                <span style={actionStyle}>{content} ↗</span>
              ) : (
                <>
                  <button
                    type="button"
                    data-url={b.url}
                    style={actionStyle}
                    onClick={() =>
                      tally({ ...clicks, [i]: (clicks[i] || 0) + 1 })
                    }
                  >
                    {content} ↗
                  </button>
                  {!!clicks[i] && (
                    <div
                      style={{ font: "13px/1.5 Arial", color: "#1c4787" }}
                      role="status"
                    >
                      Nhấp thử {clicks[i]} lần · {b.url}
                    </div>
                  )}
                </>
              )
            ) : b.kind === "divider" ? (
              <div style={{ height: 1, background: b.color }} />
            ) : b.kind === "form" ? (
              (form ?? (
                <div style={{ display: "grid", gap: 10 }}>
                  {[
                    "Họ tên",
                    "Email" + (art.requireMail ? " *" : ""),
                    "Số điện thoại" + (art.requirePhone ? " *" : ""),
                  ].map((t) => (
                    <div
                      key={t}
                      style={{
                        textAlign: "left",
                        border: "1px solid #dce4f0",
                        borderRadius: 6,
                        padding: 9,
                        color: "#61748e",
                        fontSize: 14,
                      }}
                    >
                      {t}
                    </div>
                  ))}
                  <span
                    style={{
                      background: "#145dd0",
                      color: "white",
                      padding: 11,
                      borderRadius: 7,
                    }}
                  >
                    {content}
                  </span>
                </div>
              ))
            ) : (
              content || "Nhập nội dung"
            )}
          </section>
        );
      })}
      {footer && art.surface === "Email" && (
        <div
          style={{
            padding: 18,
            textAlign: "center",
            font: "13px/1.6 Arial",
            color: "#526987",
            borderTop: "1px solid #dce4f0",
          }}
        >
          {footer}
          <br />
          Quản lý chủ đề · Hủy đăng ký · Bản xem trước
        </div>
      )}
    </div>
  );
}
export function Studio({
  library,
  art,
  save,
  close,
  person,
  footer,
}: {
  art: Art;
  library: Record<string, Art[]>;
  save: (a: Art) => void;
  close?: () => void;
  person?: Lead;
  footer?: string;
}) {
  const [a, setA] = useState(art),
    [index, idx] = useState(art.surface === "Email" ? 2 : 0),
    [phone, setPhone] = useState(false),
    [view, setView] = useState(false),
    [issue, error] = useState(""),
    [past, undo] = useState<Art[]>([]),
    [future, redo] = useState<Art[]>([]);
  const b = a.blocks[index] ?? a.blocks[0],
    paper = useRef<HTMLDivElement>(null);
  const selected = a.blocks.indexOf(b);
  function edit(next: Art, pos = selected) {
    undo([...past.slice(-29), a]);
    redo([]);
    setA(next);
    idx(Math.max(0, Math.min(pos, next.blocks.length - 1)));
    error("");
  }
  const change = (patch: Partial<Block>) =>
    edit({
      ...a,
      blocks: a.blocks.map((x) => (x === b ? { ...x, ...patch } : x)),
    });
  function move(from: number, to: number) {
    edit(moveBlock(a, from, to), to);
  }
  function insert(k: Kind) {
    const blocks = [...a.blocks];
    blocks.splice(selected + 1, 0, block(k));
    edit({ ...a, blocks }, selected + 1);
  }
  function check() {
    const msg = designError(a);
    error(msg);
    return !msg;
  }
  const isMail = a.surface === "Email";
  const fields = a.surface === "Landing page" || a.surface === "Form";
  const reusable = [
    ...(library.CTA ?? []),
    ...(library.Banner ?? []),
    ...(a.surface === "Landing page" ? (library.Form ?? []) : []),
  ];
  const picker = useRef<HTMLInputElement>(null);
  const [busy, wait] = useState(false);
  function offer() {
    if (!check()) return;
    try {
      const url = URL.createObjectURL(
        new Blob([packTemplate(a)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "VinaKIN-" + a.surface + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      if (err instanceof Error) error(err.message);
    }
  }
  function reuse(item: Art) {
    const copy = structuredClone(item);
    if (item.surface === "Form") {
      edit(
        {
          ...copy,
          name: a.name,
          surface: a.surface,
          blocks: a.blocks.flatMap((x) =>
            x.kind === "form" ? copy.blocks : [x],
          ),
        },
        0,
      );
    } else {
      const blocks = [...a.blocks];
      blocks.splice(selected + 1, 0, ...copy.blocks);
      edit({ ...a, blocks }, selected + 1);
    }
  }
  const icon = (
    label: string,
    child: ReactNode,
    act: () => void,
    disabled = false,
    on?: boolean,
  ) => (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={act}
    >
      {child}
    </button>
  );
  return (
    <div className="workbench">
      <fieldset disabled={busy} className="benchHead">
        {close && icon("Trở lại", <ArrowLeft />, close)}
        <input
          aria-label="Tên bản thiết kế"
          value={a.name}
          onChange={(e) => edit({ ...a, name: e.target.value })}
        />
        <div className="tools">
          {!view && (
            <>
              {icon(
                "Hoàn tác",
                <Undo2 />,
                () => {
                  setA(past[past.length - 1]);
                  undo(past.slice(0, -1));
                  redo([...future, a]);
                  idx(0);
                  error("");
                },
                !past.length,
              )}
              {icon(
                "Làm lại",
                <Redo2 />,
                () => {
                  setA(future[future.length - 1]);
                  redo(future.slice(0, -1));
                  undo([...past, a]);
                  idx(0);
                  error("");
                },
                !future.length,
              )}
            </>
          )}
          {icon("Máy tính", <Monitor />, () => setPhone(false), false, !phone)}
          {icon(
            "Điện thoại",
            <Smartphone />,
            () => setPhone(true),
            false,
            phone,
          )}
          <button
            onClick={() => {
              if (view || check()) setView(!view);
            }}
          >
            <Eye />
            {view ? "Chỉnh sửa" : isMail ? "Thử hiển thị" : "Xem trước"}
          </button>
          {view && (
            <button
              onClick={() => {
                if (paper.current) download(paper.current);
              }}
            >
              <Download />
              Tải HTML
            </button>
          )}
          <button
            className="primary"
            onClick={() => {
              if (check()) {
                try {
                  packTemplate(a);
                  save(a);
                } catch {
                  error("Kiểm tra kích thước và nội dung mẫu.");
                }
              }
            }}
          >
            <Save />
            {isMail ? "Áp dụng vào thư" : "Lưu phiên bản"}
          </button>
        </div>
      </fieldset>
      {issue && (
        <p role="alert" className="warn">
          {issue}
        </p>
      )}
      <fieldset
        disabled={busy}
        className={"studioGrid" + (view ? " reading" : "")}
      >
        {!view && (
          <div className="inspector">
            <div className="tools">
              <input
                type="file"
                ref={picker}
                hidden
                accept=".json"
                aria-label="Đọc tệp thiết kế"
                onChange={async (ev) => {
                  const file = ev.target.files?.[0];
                  ev.target.value = "";
                  if (!file) return;
                  if (file.size > maxBytes) return error("Tệp vượt quá 12 MB.");
                  wait(true);
                  try {
                    edit(readTemplate(await file.text(), a.surface), 0);
                  } catch (err) {
                    if (err instanceof Error) error(err.message);
                  } finally {
                    wait(false);
                  }
                }}
              />
              <button onClick={() => picker.current?.click()}>Mở mẫu</button>
              <button onClick={offer}>
                <Download />
                Tải mẫu
              </button>
            </div>
            {!!reusable.length && (
              <select
                value=""
                aria-label="Chèn bản đã lưu"
                onChange={(ev) => reuse(reusable[Number(ev.target.value)])}
              >
                <option value="" disabled>
                  Chèn bản đã lưu…
                </option>
                {reusable.map((item, i) => (
                  <option key={i} value={i}>
                    {item.surface} · {item.name} · {i + 1}
                  </option>
                ))}
              </select>
            )}
            <h3>Thêm khối</h3>
            <div className="blockMenu">
              {(Object.keys(kinds) as Kind[])
                .filter((k) => k !== "form")
                .map((k) => (
                  <button key={k} onClick={() => insert(k)}>
                    <Plus />
                    {kinds[k]}
                  </button>
                ))}
            </div>
            <div className="row wrap">
              <b>
                {selected + 1} · {kinds[b.kind]}
              </b>
              <div className="tools">
                {icon(
                  "Lên một khối",
                  <ArrowUp />,
                  () => move(selected, selected - 1),
                  selected === 0,
                )}
                {icon(
                  "Xuống một khối",
                  <ArrowDown />,
                  () => move(selected, selected + 1),
                  selected === a.blocks.length - 1,
                )}
                {icon(
                  "Nhân đôi khối",
                  <Copy />,
                  () => {
                    const blocks = [...a.blocks];
                    blocks.splice(selected + 1, 0, { ...b });
                    edit({ ...a, blocks }, selected + 1);
                  },
                  b.kind === "form",
                )}
                {icon(
                  "Xóa khối",
                  <Trash2 />,
                  () => edit({ ...a, blocks: a.blocks.filter((x) => x !== b) }),
                  a.blocks.length === 1 || b.kind === "form",
                )}
              </div>
            </div>
            {b.kind !== "divider" && (
              <label>
                {b.kind === "form" || b.kind === "button"
                  ? "Nhãn nút"
                  : b.kind === "picture"
                    ? "Văn bản thay thế"
                    : "Nội dung khối"}
                <textarea
                  rows={b.kind === "text" ? 5 : 2}
                  value={b.text}
                  onChange={(e) => change({ text: e.target.value })}
                />
              </label>
            )}
            {b.kind === "picture" && (
              <label>
                <ImageIcon />
                Ảnh từ máy
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      wait(true);
                      upload(
                        f,
                        (image) => {
                          change({ image });
                          wait(false);
                        },
                        (s) => {
                          error(s);
                          wait(false);
                        },
                      );
                    }
                  }}
                />
              </label>
            )}
            {b.kind === "button" && (
              <label>
                Liên kết HTTPS
                <input
                  value={b.url}
                  onChange={(e) => change({ url: e.target.value })}
                />
              </label>
            )}
            {b.kind === "form" && (
              <>
                <label>
                  Lời cảm ơn
                  <input
                    value={a.thank}
                    onChange={(e) => edit({ ...a, thank: e.target.value })}
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={a.requirePhone}
                    onChange={() =>
                      edit({ ...a, requirePhone: !a.requirePhone })
                    }
                  />
                  Bắt buộc số điện thoại
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={a.requireMail}
                    onChange={() => edit({ ...a, requireMail: !a.requireMail })}
                  />
                  Bắt buộc email
                </label>
              </>
            )}
            <div className="editRow">
              <select
                aria-label="Phông chữ"
                value={b.font}
                onChange={(e) => change({ font: e.target.value })}
              >
                {[
                  "Arial",
                  "Georgia",
                  "Verdana",
                  "Tahoma",
                  "Times New Roman",
                ].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <input
                aria-label="Cỡ chữ"
                type="number"
                min="10"
                max="60"
                value={b.size}
                onChange={(e) =>
                  change({
                    size: Math.max(10, Math.min(60, Number(e.target.value))),
                  })
                }
              />
            </div>
            <div className="tools">
              {icon(
                "In đậm",
                <Bold />,
                () => change({ bold: !b.bold }),
                false,
                b.bold,
              )}
              {icon(
                "In nghiêng",
                <Italic />,
                () => change({ italic: !b.italic }),
                false,
                b.italic,
              )}
              {icon(
                "Gạch chân",
                <Underline />,
                () => change({ underline: !b.underline }),
                false,
                b.underline,
              )}
              {icon(
                "Căn trái",
                <AlignLeft />,
                () => change({ align: "left" }),
                false,
                b.align === "left",
              )}
              {icon(
                "Căn giữa",
                <AlignCenter />,
                () => change({ align: "center" }),
                false,
                b.align === "center",
              )}
              {icon(
                "Căn phải",
                <AlignRight />,
                () => change({ align: "right" }),
                false,
                b.align === "right",
              )}
              {icon(
                "Nửa chiều rộng",
                <Columns2 />,
                () => change({ columns: !b.columns }),
                false,
                b.columns,
              )}
            </div>
            <div className="editRow">
              <label>
                Màu chữ
                <input
                  type="color"
                  value={b.color}
                  onChange={(e) => change({ color: e.target.value })}
                />
              </label>
              <label>
                Màu nền
                <input
                  type="color"
                  value={b.bg}
                  onChange={(e) => change({ bg: e.target.value })}
                />
              </label>
            </div>
            {["button", "picture"].includes(b.kind) && (
              <label>
                Bo góc · {b.radius} px
                <input
                  type="range"
                  max="48"
                  value={b.radius}
                  onChange={(e) => change({ radius: Number(e.target.value) })}
                />
              </label>
            )}
            <b>Giãn cách (px)</b>
            <div className="editRow">
              {["Trên", "Phải", "Dưới", "Trái"].map((t, i) => (
                <label key={t}>
                  {t}
                  <input
                    type="number"
                    min="0"
                    max="64"
                    value={b.spacing[i]}
                    onChange={(e) => {
                      const spacing: Block["spacing"] = [...b.spacing];
                      spacing[i] = Math.max(
                        0,
                        Math.min(64, Number(e.target.value)),
                      );
                      change({ spacing });
                    }}
                  />
                </label>
              ))}
            </div>
            {fields && (
              <>
                <label>
                  Thương hiệu
                  <select
                    value={a.brand}
                    onChange={(e) => edit({ ...a, brand: e.target.value })}
                  >
                    {brands.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Loại hàng quan tâm
                  <select
                    value={a.interest}
                    onChange={(e) => edit({ ...a, interest: e.target.value })}
                  >
                    {categories.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
        )}
        <div className="artBoard">
          <div className="artHint">
            {view ? (
              <>
                <Eye />
                Bản xem trước ·{" "}
                {isMail
                  ? "Không gửi thư"
                  : fields
                    ? "Lưu thiết kế trước khi thử nhận Lead"
                    : "Không mở liên kết ngoài"}
              </>
            ) : (
              <>
                <GripVertical />
                Kéo khối để đổi vị trí hoặc dùng mũi tên
              </>
            )}
          </div>
          <div className={"paper" + (phone ? " smallPaper" : "")} ref={paper}>
            <Artwork
              art={a}
              person={person}
              footer={footer}
              narrow={phone}
              select={view ? undefined : idx}
              move={view ? undefined : move}
              index={selected}
            />
          </div>
          {a.blocks
            .filter((x) => x.kind === "button")
            .map((x, i) => (
              <div className="destination" key={i}>
                {x.text} <ChevronRight /> {x.url || "Chưa có liên kết"}
              </div>
            ))}
        </div>
      </fieldset>
    </div>
  );
}
