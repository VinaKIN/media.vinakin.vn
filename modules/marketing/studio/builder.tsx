import { useEffect, useEffectEvent, useState } from "react";
import {
  documentSchema,
  safeUrl,
  brands,
  templates,
  createDoc,
  makeBlock,
  blockKinds,
  renderDoc,
  type Doc,
  type Block,
} from "./templates";
import { Heading, Select, Grip, Drop, download, useStudio } from "./kit";
export function Gallery({ type }: { type: Doc["type"] }) {
  const { s } = useStudio(),
    [brand, b] = useState<Doc["brand"]>("GERTIO"),
    [cat, c] = useState("Tất cả"),
    [key, k] = useState(""),
    [mobile, m] = useState(false);
  const all = templates.filter((t) => t.type === type);
  const chosen = all.find((t) => type + "-" + brand + "-" + t.layout === key);
  if (chosen)
    return (
      <Builder
        id={key}
        initial={s.docs[key] ?? createDoc(chosen, brand)}
        close={() => k("")}
      />
    );
  return (
    <>
      <Heading
        title={"Kho mẫu " + (type === "email" ? "Email" : "Landing page")}
        sub="12 mẫu · Mỗi thương hiệu có bộ bản nháp riêng"
      >
        <button onClick={() => m(!mobile)}>
          {mobile ? "Máy tính" : "Điện thoại"}
        </button>
      </Heading>
      <div className="vrow">
        {Object.entries(brands).map(([name, color]) => (
          <button
            key={name}
            onClick={() => b(documentSchema.shape.brand.parse(name))}
            aria-pressed={name === brand}
          >
            <i style={{ background: color }} />
            {name}
          </button>
        ))}
        <Select
          value={cat}
          label="Loại mẫu"
          items={["Tất cả", ...new Set(all.map((t) => t.category))]}
          on={c}
        />
      </div>
      <div className="vtiles">
        {all
          .filter((t) => cat === "Tất cả" || t.category === cat)
          .map((t) => {
            const id = type + "-" + brand + "-" + t.layout,
              d = s.docs[id] ?? createDoc(t, brand);
            return (
              <button
                className="vpanel vstack vtile"
                key={id}
                onClick={() => k(id)}
              >
                <div
                  className="vposter"
                  style={{
                    background: brands[brand],
                    width: mobile ? "62%" : "100%",
                  }}
                  data-pattern={t.layout % 4}
                >
                  <small>
                    {brand}　/　{String(t.layout + 1).padStart(2, "0")}
                  </small>
                  <b>{d.blocks[0]?.text || d.title}</b>
                  <div className="vart" data-pattern={t.layout % 4} />
                </div>
                <b>{d.title}</b>
                <small>
                  {t.category} · {s.docs[id] ? "Mở bản nháp" : "Dùng mẫu →"}
                </small>
              </button>
            );
          })}
      </div>
    </>
  );
}
function Builder({
  initial,
  id,
  close,
}: {
  initial: Doc;
  id: string;
  close: () => void;
}) {
  const { save, notify, user, s } = useStudio();
  const key = "vk.b.template.draft." + user + "." + id;
  const [pending] = useState(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem(key) || "null");
      const result = documentSchema.safeParse(value?.draft);
      if (
        result.success &&
        typeof value.base === "string" &&
        result.data.brand === initial.brand &&
        result.data.type === initial.type
      )
        return { draft: result.data, base: value.base as string };
    } catch {
      return undefined;
    }
  });
  const [base, setBase] = useState(
    () => pending?.base ?? JSON.stringify(s.docs[id] ?? null),
  );
  const [doc, set] = useState(pending?.draft ?? initial),
    [dirty, flag] = useState(!!pending),
    [undo, stack] = useState<Doc[]>([]),
    [idx, select] = useState(0),
    [mobile, m] = useState(false),
    [preview, view] = useState(false),
    [now, tick] = useState(Date.now);
  const current = doc.blocks[idx];
  function update(next: Doc) {
    stack((arr) => [...arr.slice(-30), doc]);
    keep(next);
  }
  function keep(next: Doc) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ base, draft: next }));
    } catch {
      notify(
        "Không lưu được bản nháp trong thẻ này. Hãy lưu mẫu trước khi chuyển trang.",
      );
    }
    set(next);
    flag(true);
  }
  const patch = (change: Partial<Block>, i = idx) =>
    update({
      ...doc,
      blocks: doc.blocks.map((b, j) => (j === i ? { ...b, ...change } : b)),
    });
  function insert(value: string, at: number) {
    const [action, raw] = value.split(":"),
      i = Number(raw),
      blocks = [...doc.blocks];
    const block = action === "new" ? makeBlock(i) : blocks.splice(i, 1)[0];
    if (!block) return;
    if (action === "move" && i < at) at--;
    blocks.splice(at, 0, block);
    select(at);
    update({ ...doc, blocks });
  }
  async function persist() {
    const ok = await save(
      "design",
      "Lưu mẫu " + id,
      (x) => {
        if (JSON.stringify(x.docs[id] ?? null) !== base)
          throw Error(
            "Mẫu đã thay đổi ở thẻ khác. Bản nháp của bạn được giữ riêng để đối chiếu.",
          );
        x.docs[id] = doc;
      },
      false,
    );
    if (ok) {
      const saved = JSON.stringify(documentSchema.parse(doc));
      setBase(saved);
      try {
        const latest = JSON.parse(sessionStorage.getItem(key) || "null");
        if (latest && JSON.stringify(latest.draft) !== JSON.stringify(doc)) {
          sessionStorage.setItem(
            key,
            JSON.stringify({ ...latest, base: saved }),
          );
          return ok;
        }
        sessionStorage.removeItem(key);
      } catch {
        notify("Đã lưu mẫu, cần kiểm tra lại bản nháp trong thẻ.");
      }
      flag(false);
    }
    return ok;
  }
  const autoSave = useEffectEvent(() => void persist());
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(autoSave, 2000);
    const leave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", leave);
    };
  }, [doc, dirty]);
  useEffect(() => {
    if (doc.layout !== 3 || !doc.deadline) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [doc.deadline, doc.layout]);
  const remaining = Math.max(
    0,
    Math.floor((Date.parse(doc.deadline + "+07:00") - now) / 1000),
  );
  function exportFile(ext: "html" | "text") {
    try {
      if (
        ext === "html" &&
        doc.blocks.some((b) => b.kind === "Nút bấm" && !safeUrl(b.url))
      ) {
        notify(
          "Cần điền đường dẫn HTTPS hợp lệ cho từng nút bấm trước khi xuất HTML.",
        );
        return;
      }
      const out = renderDoc(doc);
      download(
        id + (ext === "html" ? ".html" : ".txt"),
        out[ext],
        ext === "html" ? "text/html" : "text/plain",
      );
    } catch {
      notify("Kiểm tra nội dung và giới hạn 100 KB.");
    }
  }
  return (
    <>
      <div className="vrow">
        <button
          onClick={async () => {
            if (!dirty || (await persist())) close();
          }}
        >
          ← Kho mẫu
        </button>
        <strong>{doc.title}</strong>
        {dirty && base !== JSON.stringify(s.docs[id] ?? null) && (
          <button
            onClick={() => {
              if (
                !window.confirm(
                  "Bỏ phần chưa lưu ở thẻ này và nạp bản mới nhất?",
                )
              )
                return;
              sessionStorage.removeItem(key);
              close();
            }}
          >
            Bản lưu đã đổi · Nạp lại
          </button>
        )}
        <small>
          {dirty ? "Đang sửa · Tự lưu sau 2 giây" : "Bản nháp cục bộ"}
        </small>
        <button
          disabled={!undo.length}
          onClick={() => {
            keep(undo[undo.length - 1]);
            stack(undo.slice(0, -1));
            flag(true);
            select(0);
          }}
        >
          Hoàn tác
        </button>
        <button onClick={() => m(!mobile)}>
          {mobile ? "Máy tính" : "Di động"}
        </button>
        <button onClick={() => view(!preview)}>
          {preview ? "Sửa tiếp" : "Xem trước"}
        </button>
        <button onClick={() => exportFile("html")}>Xuất HTML</button>
        <button onClick={() => exportFile("text")}>Bản chữ</button>
        <button className="vprimary" onClick={() => persist()}>
          Lưu mẫu
        </button>
      </div>
      <div className={preview ? "" : "vthree"}>
        {!preview && (
          <div className="vpanel vstack">
            <h3>Khối nội dung</h3>
            {blockKinds.map((kind, i) =>
              kind === "Form đăng ký" && doc.type === "email" ? null : (
                <div key={kind} className="vrow">
                  <Grip label={kind} id={"block:new:" + i} />
                  <button onClick={() => insert("new:" + i, doc.blocks.length)}>
                    + {kind}
                  </button>
                </div>
              ),
            )}
          </div>
        )}
        <div className="vcanvas">
          <div
            className="vpaper"
            style={{
              maxWidth: mobile ? 348 : doc.type === "email" ? 600 : 960,
            }}
          >
            <h3 style={{ color: brands[doc.brand] }}>{doc.brand}</h3>
            {doc.blocks.map((b, i) => (
              <Drop
                cls={"vblock " + (idx === i && !preview ? "vselected" : "")}
                key={i}
                kind="block"
                label={"Trước " + b.kind}
                onDrop={(v) => insert(v, i)}
              >
                <div
                  style={{
                    textAlign: b.align,
                    fontSize: b.size,
                    background:
                      b.kind === "Ảnh mở đầu" ? brands[doc.brand] : undefined,
                    color: b.kind === "Ảnh mở đầu" ? "white" : undefined,
                    padding: 15,
                  }}
                  onClick={() => select(i)}
                >
                  {!preview && (
                    <div className="vrow">
                      <Grip id={"block:move:" + i} label={b.kind} />
                      <button onClick={() => select(i)}>{b.kind}</button>
                    </div>
                  )}
                  {b.kind === "Ảnh mở đầu" && (
                    <div className="vart" data-pattern={doc.layout % 4} />
                  )}
                  {preview ? (
                    <div style={{ whiteSpace: "pre-line" }}>
                      {b.text
                        .replaceAll("{ten}", "Quý khách")
                        .replaceAll("{phu_trach}", "VinaKIN")
                        .replaceAll("{khu_vuc}", "khu vực của quý khách")}
                    </div>
                  ) : (
                    <textarea
                      aria-label={"Sửa " + b.kind}
                      style={{
                        font: "inherit",
                        textAlign: "inherit",
                        color: "inherit",
                        background: "transparent",
                      }}
                      value={b.text}
                      onFocus={() => select(i)}
                      onChange={(e) => patch({ text: e.target.value }, i)}
                    />
                  )}
                  {b.kind === "Form đăng ký" && (
                    <p>Form xem trước · Chưa thu dữ liệu</p>
                  )}
                </div>
              </Drop>
            ))}
            {doc.layout === 3 && doc.deadline && (
              <p>
                {remaining
                  ? "Còn " +
                    Math.floor(remaining / 86400) +
                    " ngày " +
                    Math.floor((remaining % 86400) / 3600) +
                    " giờ " +
                    (remaining % 60) +
                    " giây"
                  : "Đã kết thúc"}
              </p>
            )}
            {!preview && (
              <Drop
                cls="vpanel"
                kind="block"
                label="Cuối trang"
                onDrop={(v) => insert(v, doc.blocks.length)}
              >
                Thả khối tại đây
              </Drop>
            )}
          </div>
        </div>
        {!preview && (
          <div className="vpanel vstack">
            <h3>Thiết lập</h3>
            <label>
              Tên mẫu
              <input
                value={doc.title}
                onChange={(e) => update({ ...doc, title: e.target.value })}
              />
            </label>
            {doc.type === "landing" && (
              <>
                <label>
                  Đường dẫn /p/
                  <input
                    value={doc.slug}
                    onChange={(e) => update({ ...doc, slug: e.target.value })}
                  />
                </label>
                <label>
                  Mô tả
                  <input
                    value={doc.description}
                    onChange={(e) =>
                      update({ ...doc, description: e.target.value })
                    }
                  />
                </label>
              </>
            )}
            {doc.layout === 3 && (
              <label>
                Kết thúc (giờ Việt Nam)
                <input
                  type="datetime-local"
                  value={doc.deadline}
                  onChange={(e) => update({ ...doc, deadline: e.target.value })}
                />
              </label>
            )}
            {current && (
              <>
                <b>{current.kind}</b>
                <textarea
                  value={current.text}
                  onChange={(e) => patch({ text: e.target.value })}
                />
                <div className="vrow">
                  {["{ten}", "{khu_vuc}", "{phu_trach}"].map((t) => (
                    <button
                      key={t}
                      onClick={() => patch({ text: current.text + t })}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <label>
                  Cỡ chữ · {current.size}px
                  <input
                    type="range"
                    min="12"
                    max="56"
                    value={current.size}
                    onChange={(e) => patch({ size: +e.target.value })}
                  />
                </label>
                <div className="vrow">
                  {(["left", "center", "right"] as const).map((align, i) => (
                    <button
                      key={align}
                      aria-pressed={current.align === align}
                      onClick={() => patch({ align })}
                    >
                      {["Trái", "Giữa", "Phải"][i]}
                    </button>
                  ))}
                </div>
                {["Ảnh mở đầu", "Bộ ảnh", "Nút bấm"].includes(current.kind) && (
                  <label>
                    Liên kết HTTPS khi xuất
                    <input
                      value={current.url}
                      onChange={(e) => patch({ url: e.target.value })}
                    />
                  </label>
                )}
                <button
                  onClick={() => {
                    const blocks = doc.blocks.slice();
                    blocks.splice(idx, 0, { ...current });
                    update({ ...doc, blocks });
                  }}
                >
                  Nhân đôi
                </button>
                <button
                  onClick={() => {
                    update({
                      ...doc,
                      blocks: doc.blocks.filter((_, j) => j !== idx),
                    });
                    select(0);
                  }}
                >
                  Gỡ khối
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
