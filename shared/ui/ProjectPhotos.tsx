"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Camera, Check, ImagePlus, Settings2, Trash2, X } from "lucide-react";
import {
  emptyAlbum,
  preparePhoto,
  readAlbum,
  saveAlbum,
  type LocalPhoto,
} from "./project-photo";

function Frame({ photo }: { photo: LocalPhoto }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo.blob);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo.blob]);
  return (
    <picture>
      <img
        ref={image}
        alt={photo.caption || "Ảnh công trình"}
        style={{
          objectFit: photo.fit,
          objectPosition: photo.x + "% " + photo.y + "%",
        }}
      />
    </picture>
  );
}
function useAlbum(id: string) {
  const [saved, put] = useState(emptyAlbum),
    [issue, warn] = useState("");
  useEffect(() => {
    let live = true;
    function load() {
      readAlbum(id)
        .then((a) => {
          if (live) {
            put(a);
            warn("");
          }
        })
        .catch(() => {
          if (live)
            warn(
              "Không thể mở kho ảnh trong trình duyệt. Vui lòng kiểm tra quyền lưu trữ.",
            );
        });
    }
    function update(e: Event) {
      if (e instanceof CustomEvent && e.detail === id) load();
    }
    load();
    window.addEventListener("vk-album", update);
    window.addEventListener("focus", load);
    return () => {
      live = false;
      window.removeEventListener("vk-album", update);
      window.removeEventListener("focus", load);
    };
  }, [id]);
  return { saved, issue };
}
export function PhotoCover({ albumKey }: { albumKey: string }) {
  const { saved } = useAlbum(albumKey);
  const cover = saved.photos.find((p) => p.id === saved.cover);
  return cover ? (
    <span className="vk-photo-cover" data-fit={cover.fit}>
      <Frame photo={cover} />
    </span>
  ) : null;
}
type Props = {
  albumKey: string;
  dashboard?: boolean;
  product?: string;
  children?: ReactNode;
};
export function ProjectPhotos(props: Props) {
  return <PhotoEditor key={props.albumKey} {...props} />;
}
function PhotoEditor({ albumKey, dashboard, product, children }: Props) {
  const { saved, issue } = useAlbum(albumKey),
    [draft, edit] = useState(emptyAlbum),
    [selected, select] = useState(""),
    [err, error] = useState(""),
    [busy, lock] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const current = draft.photos.find((p) => p.id === selected);
  const start = (id?: string) => {
    edit(saved);
    select(id || saved.cover || saved.photos[0]?.id || "");
    error("");
    ref.current?.showModal();
  };
  function patch(part: Partial<LocalPhoto>) {
    edit({
      ...draft,
      photos: draft.photos.map((p) => (p === current ? { ...p, ...part } : p)),
    });
  }
  async function upload(files: File[]) {
    if (!files.length || busy) return;
    if (files.length + draft.photos.length > 12) {
      error("Mỗi bộ ảnh tối đa 12 hình. Hãy chọn ít hơn hoặc bỏ bớt ảnh cũ.");
      return;
    }
    lock(true);
    error("");
    try {
      const added: LocalPhoto[] = [];
      for (const file of files) {
        const photo = await preparePhoto(file);
        if (dashboard || product) photo.fit = "contain";
        added.push(photo);
      }
      edit({
        ...draft,
        cover: draft.cover || added[0].id,
        photos: [...draft.photos, ...added],
      });
      select(added[0].id);
    } catch (e) {
      error(e instanceof Error ? e.message : "Không đọc được ảnh.");
    } finally {
      lock(false);
    }
  }
  async function save() {
    if (busy) return;
    lock(true);
    try {
      await saveAlbum(albumKey, draft);
      ref.current?.close();
    } catch (e) {
      error(e instanceof Error ? e.message : "Không lưu được ảnh.");
    } finally {
      lock(false);
    }
  }
  const gallery = saved.photos
    .slice()
    .sort(
      (a, b) => Number(b.id === saved.cover) - Number(a.id === saved.cover),
    );
  return (
    <div
      className={
        "vk-photo-strip" +
        (dashboard ? " vk-photo-prefs" : product ? " vk-product-photo" : "")
      }
    >
      {product &&
        (saved.cover && gallery[0]?.id === saved.cover ? (
          <Frame photo={gallery[0]} />
        ) : (
          children
        ))}
      <div className="vk-photo-head">
        {!dashboard && !product && (
          <strong>
            <Camera size={18} />
            Ảnh công trình · {saved.photos.length}
          </strong>
        )}
        {!product && children}
        <button
          type="button"
          className="vk-utility"
          aria-label={product ? "Đổi ảnh " + product : undefined}
          aria-haspopup="dialog"
          onClick={() => start()}
        >
          {dashboard ? <Settings2 size={16} /> : <ImagePlus size={16} />}
          {dashboard
            ? "Tùy chỉnh Dashboard"
            : product
              ? "Đổi ảnh"
              : "Thêm ảnh công trình"}
        </button>
      </div>
      {!dashboard && !product && gallery.length > 0 && (
        <div className="vk-photo-grid">
          {gallery.map((p) => (
            <button key={p.id} type="button" onClick={() => start(p.id)}>
              <Frame photo={p} />
              <span>{p.caption || "Xem ảnh"}</span>
            </button>
          ))}
        </div>
      )}
      <dialog
        ref={ref}
        className="vk-local-modal"
        data-vk-local=""
        aria-label={product ? "Ảnh " + product : "Tùy chỉnh ảnh công trình"}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => edit(emptyAlbum())}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <strong>
            {dashboard
              ? "Ảnh bìa Dashboard"
              : product
                ? "Ảnh " + product
                : "Bộ ảnh công trình"}
          </strong>
          <button
            type="button"
            aria-label="Đóng tùy chỉnh ảnh"
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            <X size={18} />
          </button>
        </header>
        <div className="vk-local-content">
          <p>
            Ảnh chỉ lưu trong trình duyệt này. Dùng ảnh mẫu khi trình bày trên
            máy chung.
          </p>
          <fieldset disabled={busy || !!issue}>
            <label
              className="vk-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void upload(Array.from(e.dataTransfer.files));
              }}
            >
              <ImagePlus />
              {product
                ? "Chọn hoặc kéo thả ảnh sản phẩm"
                : "Chọn hoặc kéo thả ảnh công trình"}
              <small>
                JPG, PNG, WebP · 10 MB mỗi ảnh · {draft.photos.length}/12
              </small>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  void upload(Array.from(e.target.files || []));
                  e.target.value = "";
                }}
              />
            </label>
            {current && (
              <>
                <div className="vk-photo-grid">
                  {draft.photos.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      aria-pressed={p === current}
                      onClick={() => select(p.id)}
                    >
                      <Frame photo={p} />
                      <span>
                        {p.id === draft.cover ? "★ " : ""}
                        {p.caption || "Ảnh"}
                      </span>
                    </button>
                  ))}
                </div>
                {(dashboard || product) && selected !== draft.cover && (
                  <p role="status">
                    Ảnh đang chọn chưa là ảnh bìa. Chọn “Đặt làm ảnh bìa” để
                    thay ảnh đang hiển thị.
                  </p>
                )}
                <div className="vk-photo-preview">
                  <Frame photo={current} />
                </div>
                {dashboard && (
                  <p>
                    Ảnh nằm bên phải tiêu đề trên máy tính và bên dưới trên điện
                    thoại. Chọn “Giữ trọn ảnh” để thấy đầy đủ công trình.
                  </p>
                )}
                <label>
                  Chú thích
                  <input
                    type="text"
                    maxLength={110}
                    value={current.caption}
                    onChange={(e) => patch({ caption: e.target.value })}
                  />
                </label>
                <div className="vk-local-pair">
                  <label>
                    Khung hình
                    <select
                      value={current.fit}
                      onChange={(e) =>
                        patch({
                          fit:
                            e.target.value === "contain" ? "contain" : "cover",
                        })
                      }
                    >
                      <option value="cover">Lấp đầy</option>
                      <option value="contain">Giữ trọn ảnh</option>
                    </select>
                  </label>
                  {(["x", "y"] as const).map((axis) => (
                    <label key={axis}>
                      {axis === "x" ? "Vị trí ngang" : "Vị trí dọc"}
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={current[axis]}
                        onChange={(e) =>
                          patch({ [axis]: Number(e.target.value) })
                        }
                      />
                    </label>
                  ))}
                </div>
                <div className="vk-local-pair">
                  <button
                    type="button"
                    aria-pressed={draft.cover === selected}
                    onClick={() => edit({ ...draft, cover: selected })}
                  >
                    {draft.cover === selected ? (
                      <>
                        <Check size={16} />
                        Ảnh bìa
                      </>
                    ) : (
                      "Đặt làm ảnh bìa"
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const photos = draft.photos.filter((p) => p !== current);
                      edit({
                        ...draft,
                        photos,
                        cover: draft.cover === selected ? "" : draft.cover,
                      });
                      select(photos[0]?.id || "");
                    }}
                  >
                    <Trash2 size={16} />
                    Bỏ ảnh
                  </button>
                  {(dashboard || product) && draft.cover && (
                    <button
                      type="button"
                      onClick={() => edit({ ...draft, cover: "" })}
                    >
                      {product ? "Dùng ảnh gốc" : "Dùng nền gốc"}
                    </button>
                  )}
                </div>
              </>
            )}
          </fieldset>
          {(issue || err) && <p role="alert">{issue || err}</p>}
        </div>
        <footer>
          <button
            type="button"
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            Hủy
          </button>
          <button
            type="button"
            className="vk-accept"
            disabled={busy || !!issue}
            onClick={() => void save()}
          >
            {busy ? "Đang xử lý…" : "Lưu ảnh"}
          </button>
        </footer>
      </dialog>
    </div>
  );
}
