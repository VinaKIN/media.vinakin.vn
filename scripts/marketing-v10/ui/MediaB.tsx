import { useCallback, useEffect, useState } from "react";
import type { BProps } from "./ToolsB";
type Asset = {
  id: string;
  name: string;
  brand: string;
  kind: string;
  file: File;
  end: string;
  right: string;
  campaign: string;
  version: number;
};
const sizes = [
  [1080, 1080],
  [1080, 1350],
  [1080, 1920],
  [1200, 628],
  [1920, 1080],
  [1200, 900],
];
const ratios = ["9 / 16", "1 / 1", "16 / 9"];
function vault(save?: Asset): Promise<Asset[]> {
  return new Promise((ok, no) => {
    const req = indexedDB.open("vinakin.marketing.preview.funnel.media", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("assets", { keyPath: "id" });
    req.onerror = () => no(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("assets", save ? "readwrite" : "readonly"),
        st = tx.objectStore("assets");
      if (save) st.add(save);
      const list = st.getAll();
      tx.oncomplete = () => {
        db.close();
        ok(list.result);
      };
      tx.onabort = () => {
        db.close();
        no(tx.error);
      };
    };
  });
}
function download(file: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function Viewer({ file, clip, decoded }: { file: File; clip: boolean; decoded: (value: File | null) => void }) {
  const [ratio, size] = useState(0),
    [caption, change] = useState(""),
    [error, fail] = useState("");
  const [width, height] = sizes[ratio];
  const bind = useCallback(
    (node: HTMLVideoElement | HTMLImageElement | null) => {
      if (!node) return;
      const src = URL.createObjectURL(file);
      node.src = src;
      return () => URL.revokeObjectURL(src);
    },
    [file],
  );
  async function render() {
    try {
      const pic = await createImageBitmap(file),
        canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const brush = canvas.getContext("2d");
      if (!brush) throw Error();
      const k = Math.min(width / pic.width, height / pic.height);
      brush.fillStyle = "#f7f9fc";
      brush.fillRect(0, 0, width, height);
      brush.drawImage(
        pic,
        (width - pic.width * k) / 2,
        (height - pic.height * k) / 2,
        pic.width * k,
        pic.height * k,
      );
      pic.close();
      canvas.toBlob((blob) =>
        blob
          ? download(blob, "vinakin-" + width + "x" + height + ".png")
          : fail("Không xuất được ảnh."),
      );
    } catch {
      fail("Không đọc được ảnh. Hãy chọn lại tệp.");
    }
  }
  return (
    <>
      <div className="bfilters">
        {(clip ? ratios : sizes.map(([w, h]) => w + " × " + h)).map((s, i) => (
          <button key={s} aria-pressed={ratio === i} onClick={() => size(i)}>
            {s}
          </button>
        ))}
      </div>
      <div
        className="bframe"
        style={{ aspectRatio: clip ? ratios[ratio] : width + " / " + height }}
      >
        {clip ? (
          <video
            ref={bind}
            controls
            onLoadedData={e => { if (e.currentTarget.videoWidth) decoded(file); }}
            onError={() => { decoded(null); fail("Không phát được video này."); }}
          />
        ) : (
          <picture>
            <img
              ref={bind}
              alt="Xem trước toàn bộ sản phẩm"
              onLoad={e => { if (e.currentTarget.naturalWidth) decoded(file); }}
              onError={() => { decoded(null); fail("Tệp ảnh không hợp lệ."); }}
            />
          </picture>
        )}
        {clip && caption && <span>{caption}</span>}
      </div>
      {clip ? (
        <>
          <label>
            Phụ đề mở đầu · 5 giây
            <textarea
              rows={2}
              maxLength={200}
              value={caption}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <button
            disabled={!caption.trim() || !!error}
            onClick={() =>
              download(
                new Blob(
                  [
                    "WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n",
                    caption.replace(/[<>\r\n]/g, " "),
                    "\n",
                  ],
                  { type: "text/vtt" },
                ),
                "vinakin.vtt",
              )
            }
          >
            Tải phụ đề VTT
          </button>
        </>
      ) : (
        <button disabled={!!error} onClick={render}>
          Xuất ảnh PNG · {width} × {height}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function MediaB({ ctx, route, goto }: BProps) {
  const brand = ctx.m.campaigns.find((c) => c.id === ctx.cid)!.brand;
  const [collection, load] = useState<Asset[]>([]),
    [choice, pick] = useState(""),
    [validFile, decoded] = useState<File | null>(null),
    [file, read] = useState<File | null>(null);
  const [right, setRight] = useState(""),
    [end, setEnd] = useState(""),
    [msg, notify] = useState(""),
    [busy, pause] = useState(false);
  useEffect(() => {
    let live = true;
    vault().then(
      (a) => {
        if (live) load(a);
      },
      () => notify("Không mở được kho cục bộ."),
    );
    return () => {
      live = false;
    };
  }, []);
  const [today] = useState(() =>
    new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
  );
  const list = collection
    .filter((a) => a.brand === brand && a.campaign === ctx.cid)
    .reverse();
  const selected = list.find((a) => a.id === choice && a.end >= today);
  const clip = route === "ai-video";
  const type = clip ? "video" : "image";
  const accept = clip
    ? "video/mp4,video/webm"
    : "image/jpeg,image/png,image/webp";
  const chosen = route === "library" ? selected?.file : file;
  async function save() {
    if (!file || validFile !== file || !right.trim() || end < today || busy) return;
    pause(true);
    try {
      const matching = list.filter((a) => a.name === file.name);
      const asset = {
        id: crypto.randomUUID(),
        file,
        name: file.name,
        kind: type,
        brand,
        right,
        end,
        campaign: ctx.cid,
        version: matching.length + 1,
      };
      load(await vault(asset));
      notify("Đã lưu phiên bản " + asset.version + " trong Thư viện.");
      read(null);
    } catch {
      notify("Lưu thất bại. Kiểm tra dung lượng trình duyệt.");
    } finally {
      pause(false);
    }
  }
  return (
    <div className="bgrid">
      <section className="bpanel">
        <h2>
          {route === "library"
            ? "Thư viện · " + brand
            : clip
              ? "Dựng khung video"
              : "Làm ảnh đa kích thước"}
        </h2>
        {route === "library" ? (
          <>
            {!list.length && <p>Chưa có tài sản trong chiến dịch này.</p>}
            {list.map((a) => (
              <article key={a.id}>
                <b>
                  {a.name} · v{a.version}
                </b>
                <p>
                  {a.right} · {a.end}
                </p>
                <button disabled={a.end < today} onClick={() => pick(a.id)}>
                  {a.end < today ? "Hết quyền sử dụng" : "Mở phiên bản"}
                </button>
              </article>
            ))}
            <div className="bfilters">
              <button onClick={() => goto("ai-image")}>Thêm ảnh</button>
              <button onClick={() => goto("ai-video")}>Thêm video</button>
            </div>
          </>
        ) : (
          <>
            <p>
              {clip
                ? "Xem thử theo tỉ lệ kênh và xuất riêng phụ đề. Giữ nguyên tệp video."
                : "Giữ nguyên tỉ lệ sản phẩm, thêm nền sáng để vừa từng khổ."}
            </p>
            <label>
              Chọn tệp · tối đa 20 MB
              <input
                type="file"
                accept={accept}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  notify("");
                  decoded(null);
                  read(null);
                  if (f) {
                    if (
                      f.size > 20 * 1024 * 1024 ||
                      !accept.split(",").includes(f.type) ||
                      !f.size
                    )
                      notify("Tệp không đúng định dạng hoặc kích thước.");
                    else read(f);
                  }
                  e.target.value = "";
                }}
              />
            </label>
            <label>
              Nguồn và quyền sử dụng
              <input
                value={right}
                maxLength={160}
                placeholder="Ghi rõ nguồn, phạm vi và phần AI đã chỉnh (nếu có)"
                onChange={(e) => setRight(e.target.value)}
              />
            </label>
            <label>
              Quyền dùng đến hết ngày
              <input
                type="date"
                min={today}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
            <div className="bfilters">
              <button
                className="bmain"
                disabled={busy || !file || validFile !== file || !right.trim() || end < today}
                onClick={save}
              >
                Lưu phiên bản
              </button>
              <button onClick={() => goto("library")}>Thư viện</button>
            </div>
          </>
        )}
        <small role="status">{msg}</small>
        <small>
          Chỉ dùng tệp thử đã có quyền, lưu trong hồ sơ trình duyệt này. Chưa
          đồng bộ kho media.
        </small>
      </section>
      <section className="bpanel">
        <h2>Xem trước</h2>
        {chosen ? (
          <Viewer
            key={choice + chosen.name + chosen.lastModified}
            file={chosen}
            decoded={decoded}
            clip={chosen.type.startsWith("video/")}
          />
        ) : (
          <p>Chọn tệp để xem các kích thước và tùy chọn xuất.</p>
        )}
      </section>
    </div>
  );
}
