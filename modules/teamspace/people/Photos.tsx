import { useEffect, useRef, useState } from "react";
import { ImagePlus, RotateCw, Upload, Camera, RefreshCcw } from "lucide-react";
import { PersonImage, photoStore } from "../../../shared/ui/PersonImage";
import { maxFile, readSheets } from "../../../shared/data/logic/sheet";
import { metadata } from "../logic/attachments";
import { type Slot, photoOf } from "../logic/personal";
import { type Row } from "../logic/directory";
import { Drawer, download } from "../Forms";
import { useDesk, initials } from "./Desk";
export const names = {
  avatar: "Ảnh đại diện",
  cover: "Ảnh bìa",
  official: "Ảnh hồ sơ chính thức",
  project: "Ảnh dự án",
};
const accept = ".jpg,.jpeg,.png";
const sizes = {
  avatar: [512, 512],
  cover: [1440, 480],
  official: [480, 640],
  project: [1080, 720],
};
const reset = { zoom: 1, x: 0, y: 0, angle: 0 };
async function decode(file: File) {
  if (file.size > maxFile || !file.size || !/[.](jpe?g|png)$/i.test(file.name))
    throw Error("Chọn JPG hoặc PNG, tối đa 10 MB mỗi ảnh.");
  await metadata(file);
  const img = await createImageBitmap(file);
  if (img.width * img.height > 40000000) {
    img.close();
    throw Error("Ảnh quá lớn. Vui lòng giảm độ phân giải.");
  }
  return img;
}
function draw(
  canvas: HTMLCanvasElement,
  img: ImageBitmap,
  slot: Slot,
  opts: typeof reset,
) {
  const [w, h] = sizes[slot],
    rotated = opts.angle % 180 !== 0;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Không tạo được bản xem trước.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  const a = rotated ? img.height : img.width,
    b = rotated ? img.width : img.height;
  const scale = Math.max(w / a, h / b) * opts.zoom;
  ctx.translate(
    w / 2 + ((a * scale - w) * opts.x) / 200,
    h / 2 + ((b * scale - h) * opts.y) / 200,
  );
  ctx.rotate((opts.angle * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
}
async function pack(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((yes, no) =>
    canvas.toBlob(
      (b) => (b ? yes(b) : no(Error("Không tạo được ảnh."))),
      "image/jpeg",
      0.9,
    ),
  );
  return { blob, file: await metadata(new File([blob], "profile.jpg")) };
}
type Part = Awaited<ReturnType<typeof pack>> & {
  id: string;
  slot: Slot;
  caption?: string;
};
function usePhotoSave() {
  const { save } = useDesk();
  return async (id: string, items: Part[]) => {
    await photoStore(true, (s) => {
      for (const part of items) s.add(part.blob, part.file.key);
      return () => true;
    });
    const done = await save(id, {
      kind: "photos",
      items: items.map(({ file, id, slot, caption }) => ({
        file,
        id,
        slot,
        caption,
      })),
    });
    if (!done)
      await photoStore(true, (s) => {
        for (const part of items) s.delete(part.file.key);
        return () => true;
      });
    return done;
  };
}
function failText(e: unknown) {
  return e instanceof Error && e.name === "Error"
    ? e.message
    : "Không xử lý được ảnh. Kiểm tra định dạng JPG, PNG và dung lượng trình duyệt.";
}
export function PhotoEdit({
  p,
  slot,
  close,
}: {
  p: Row;
  slot: Slot;
  close: () => void;
}) {
  const { save, error: deskError } = useDesk();
  const [img, set] = useState<ImageBitmap>(),
    [error, fail] = useState(""),
    [opts, change] = useState(reset),
    [busy, lock] = useState(false),
    [caption, type] = useState("");
  const store = usePhotoSave();
  const canvas = useRef<HTMLCanvasElement>(null),
    round = useRef<HTMLCanvasElement>(null);
  const history = (p.info.personal?.images ?? [])
    .filter((x) => x.slot === slot)
    .slice()
    .reverse();
  useEffect(() => () => img?.close(), [img]);
  useEffect(() => {
    if (img && canvas.current) {
      draw(canvas.current, img, slot, opts);
      if (round.current) draw(round.current, img, slot, opts);
    }
  }, [img, opts, slot]);
  async function read(file?: File) {
    if (!file || busy) return;
    set(undefined);
    lock(true);
    fail("");
    try {
      const loaded = await decode(file);
      change(reset);
      set(loaded);
    } catch (e) {
      fail(failText(e));
    } finally {
      lock(false);
    }
  }
  async function commit() {
    if (!canvas.current || busy) return;
    lock(true);
    fail("");
    try {
      if (
        await store(p.id, [
          {
            id: p.id,
            slot,
            caption: caption.trim(),
            ...(await pack(canvas.current)),
          },
        ])
      )
        close();
    } catch (e) {
      fail(failText(e));
    } finally {
      lock(false);
    }
  }
  return (
    <Drawer
      title={names[slot] + " · " + p.name}
      dirty={!!img && !busy}
      close={() => {
        if (!busy) close();
      }}
      error={error || deskError}
    >
      <div className="ts-body pc-studio">
        <p className="pp-info">
          Chỉ chọn hình minh họa giả định. Ảnh sau khi cắt được lưu trên trình
          duyệt này. JPG hoặc PNG, tối đa 10 MB.
        </p>
        <fieldset disabled={busy}>
          <label
            className="pc-pick"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void read(e.dataTransfer.files[0]);
            }}
          >
            <ImagePlus size={24} />
            {img ? "Chọn ảnh khác" : "Kéo ảnh vào đây hoặc chọn tệp"}
            <input
              type="file"
              aria-label="Chọn ảnh"
              accept={accept}
              onChange={(e) => {
                void read(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {img && (
            <>
              <div className="pc-canvases">
                <canvas aria-label="Vùng cắt ảnh" ref={canvas} />
                {slot === "avatar" && (
                  <canvas ref={round} aria-label="Dạng tròn" />
                )}
              </div>
              <div className="pc-sliders">
                {(["zoom", "x", "y"] as const).map((key, i) => (
                  <label key={key}>
                    {["Thu phóng", "Dịch ngang", "Dịch dọc"][i]}
                    <input
                      type="range"
                      min={i ? -100 : 1}
                      max={i ? 100 : 4}
                      step={i ? 1 : 0.01}
                      value={opts[key]}
                      onChange={(e) =>
                        change({ ...opts, [key]: Number(e.target.value) })
                      }
                    />
                  </label>
                ))}
              </div>
              {slot === "project" && (
                <label>
                  Tên dự án hoặc thành tích
                  <input
                    maxLength={100}
                    value={caption}
                    onChange={(e) => type(e.target.value)}
                  />
                </label>
              )}
              <div className="pp-bar">
                <button
                  className="ts-btn"
                  onClick={() =>
                    change({ ...opts, angle: (opts.angle + 90) % 360 })
                  }
                >
                  <RotateCw size={16} /> Xoay 90°
                </button>
                <button className="ts-btn" onClick={() => change(reset)}>
                  Đặt lại
                </button>
                <button
                  className="ts-btn ts-main"
                  disabled={slot === "project" && !caption.trim()}
                  onClick={() => void commit()}
                >
                  Lưu ảnh
                </button>
              </div>
            </>
          )}
          {busy && <progress aria-label="Đang xử lý ảnh" />}
          {slot !== "project" && !img && history.length > 0 && (
            <>
              <div className="pp-bar">
                <h3>Lịch sử ảnh</h3>
                {photoOf(p, slot) && (
                  <button
                    className="pp-link"
                    onClick={async () => {
                      if (
                        await save(p.id, { kind: "choosePhoto", slot, key: "" })
                      )
                        close();
                    }}
                  >
                    Về mặc định
                  </button>
                )}
              </div>
              {history.map((x) => (
                <div className="pp-line" key={x.file.key}>
                  <span className="pc-thumb">
                    <PersonImage token={x.file.key}>Ảnh lỗi</PersonImage>
                  </span>
                  {new Date(x.at).toLocaleString("vi-VN")}
                  {photoOf(p, slot) === x ? (
                    <b>Đang dùng</b>
                  ) : (
                    <button
                      className="ts-btn"
                      onClick={async () => {
                        if (
                          await save(p.id, {
                            kind: "choosePhoto",
                            slot,
                            key: x.file.key,
                          })
                        )
                          close();
                      }}
                    >
                      <RefreshCcw size={14} /> Dùng lại
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
        </fieldset>
      </div>
    </Drawer>
  );
}
export function PhotoAction({ p, slot }: { p: Row; slot: Slot }) {
  const { editor } = useDesk(),
    [show, set] = useState(false);
  if (editor !== (slot === "official")) return null;
  return (
    <>
      <button type="button" className="ts-btn" onClick={() => set(true)}>
        <Camera size={16} />
        {names[slot]}
      </button>
      {show && <PhotoEdit p={p} slot={slot} close={() => set(false)} />}
    </>
  );
}
function SmallPreview({
  file,
  slot,
}: {
  file: File;
  slot: "avatar" | "official";
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    void decode(file)
      .then((img) => {
        if (live && ref.current) draw(ref.current, img, slot, reset);
        img.close();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [file, slot]);
  return (
    <canvas
      style={{ width: 42, height: slot === "avatar" ? 42 : 56 }}
      ref={ref}
    />
  );
}
export function BatchPhotos() {
  const { rows, editor } = useDesk(),
    [files, choose] = useState<{ file: File; id: string }[]>([]),
    [busy, lock] = useState(false),
    [err, fail] = useState(""),
    [slot, select] = useState<"avatar" | "official">("official");
  const [page, next] = useState(0);
  const store = usePhotoSave();
  if (!editor) return null;
  const issues = files.map(({ id, file }) => {
    const p = rows.find((r) => r.id === id);
    return !p || p.left
      ? "Sai mã hoặc đã nghỉ"
      : files.filter((x) => x.id === id || x.file.name === file.name).length !==
          1
        ? "Trùng mã hoặc tên tệp"
        : slot === "avatar" && photoOf(p, "avatar")
          ? "Đã có ảnh đại diện"
          : "";
  });
  const bad = issues.filter(Boolean).length;
  async function manifest(file?: File) {
    if (!file) return;
    lock(true);
    try {
      if (file.size > maxFile) throw Error("Bảng kê vượt 10 MB.");
      const [sheet] = await readSheets(file.name, await file.arrayBuffer());
      const data = sheet.rows.slice(1);
      if (
        data.length !== files.length ||
        new Set(data.map((r) => r[0])).size !== files.length
      )
        throw Error("Mỗi ảnh cần đúng một dòng trong bảng kê.");
      choose(
        files.map((x) => {
          const row = data.find((r) => r[0] === x.file.name);
          if (!row?.[1]) throw Error("Thiếu tên ảnh hoặc mã nhân viên.");
          return { ...x, id: row[1].trim().toUpperCase() };
        }),
      );
      fail("");
      next(0);
    } catch (e) {
      fail(failText(e));
    } finally {
      lock(false);
    }
  }
  async function submit() {
    if (busy || bad || !files.length) return;
    lock(true);
    fail("");
    const canvas = document.createElement("canvas"),
      parts: Part[] = [];
    try {
      for (const part of files) {
        const img = await decode(part.file);
        try {
          draw(canvas, img, slot, reset);
        } finally {
          img.close();
        }
        parts.push({ id: part.id, slot, ...(await pack(canvas)) });
      }
      if (await store("", parts)) {
        choose([]);
        next(0);
      }
    } catch (e) {
      fail(failText(e));
    } finally {
      lock(false);
    }
  }
  return (
    <details className="pp-box pc-studio">
      <summary>
        <Upload size={16} /> Nhập ảnh hàng loạt
      </summary>
      <fieldset disabled={busy}>
        <p>
          Đặt tên theo mã nhân viên, ví dụ NS015.jpg, hoặc nạp bảng kê sau khi
          chọn ảnh. Ảnh được cắt giữa khung. Chỉ dùng ảnh giả định.
        </p>
        <div className="pp-bar">
          <label>
            Loại ảnh
            <select
              value={slot}
              onChange={(e) =>
                select(e.target.value === "avatar" ? "avatar" : "official")
              }
            >
              <option value="official">Ảnh hồ sơ chính thức</option>
              <option value="avatar">Ảnh đại diện còn trống</option>
            </select>
          </label>
          <label>
            Ảnh cần ghép
            <input
              type="file"
              multiple
              accept={accept}
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                e.target.value = "";
                fail("");
                next(0);
                choose([]);
                if (list.length > 500) {
                  fail("Tối đa 500 ảnh mỗi lô.");
                  return;
                }
                choose(
                  list.map((file) => ({
                    file,
                    id: file.name.split(/__|\./)[0].trim().toUpperCase(),
                  })),
                );
              }}
            />
          </label>
        </div>
        {!!files.length && (
          <>
            <div className="pp-bar">
              <button
                className="ts-btn"
                onClick={() =>
                  download("Bang-ke-anh", [
                    ["Tên tệp", "Mã nhân viên"],
                    ...files.map((x) => [x.file.name, x.id]),
                  ])
                }
              >
                Tải bảng kê ảnh
              </button>
              <label>
                Đọc bảng kê ảnh
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => {
                    void manifest(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {files.slice(page * 10, page * 10 + 10).map((x, i) => (
              <div className="pp-line" key={i}>
                <SmallPreview file={x.file} slot={slot} />
                <span>{x.file.name}</span>
                <input
                  aria-label={"Mã ảnh " + (page * 10 + i + 1)}
                  value={x.id}
                  onChange={(e) =>
                    choose(
                      files.map((f) =>
                        x === f
                          ? { ...x, id: e.target.value.toUpperCase().trim() }
                          : f,
                      ),
                    )
                  }
                />
                <span>
                  {issues[page * 10 + i] ||
                    rows.find((p) => p.id === x.id)?.name}
                </span>
              </div>
            ))}
            <div className="pp-bar">
              <button
                className="ts-btn"
                disabled={!page}
                onClick={() => next(page - 1)}
              >
                Trước
              </button>
              {page + 1}/{Math.ceil(files.length / 10)}
              <button
                className="ts-btn"
                disabled={(page + 1) * 10 >= files.length}
                onClick={() => next(page + 1)}
              >
                Sau
              </button>
              <b>{bad} lỗi</b>
              <button
                className="ts-btn ts-main"
                disabled={!!bad}
                onClick={() => void submit()}
              >
                Xác nhận ghép {files.length} ảnh
              </button>
            </div>
          </>
        )}
        {err && (
          <p role="alert" className="ts-error">
            {err}
          </p>
        )}
        {busy && <progress />}
      </fieldset>
    </details>
  );
}
export function Face({ p }: { p: Row }) {
  const { editor } = useDesk();
  const [show, toggle] = useState(false);
  const face = (
    <PersonImage token={photoOf(p, "avatar")?.file.key}>
      {initials(p.name)}
    </PersonImage>
  );
  return editor ? (
    <div className="pc-face">{face}</div>
  ) : (
    <>
      <button
        className="pc-face"
        onClick={() => toggle(true)}
        aria-label="Đổi ảnh đại diện"
      >
        {face}
        <i>
          <Camera size={15} />
        </i>
      </button>
      {show && <PhotoEdit slot="avatar" p={p} close={() => toggle(false)} />}
    </>
  );
}
