import { useEffect, useRef, useState, type ReactNode } from "react";
import { FileText, Mic, Square, X } from "lucide-react";
import {
  documents,
  maxFiles,
  maxSeconds,
  minutes,
  weight,
  type FileRef,
} from "../../../lib/group/chat-parts";
import { Modal } from "../Agenda";
import { prepare, soundOf, useFile, useShelf, type Pending } from "./files";

export type Attach = ReturnType<typeof useAttach>;
// Photos, documents and recordings waiting to go with the next message. Used
// by the chat and by the page of outside people.
export function useAttach() {
  const [list, set] = useState<Pending[]>([]),
    [error, tell] = useState(""),
    [loading, hold] = useState(false),
    [recording, record] = useState(false),
    photos = useRef<HTMLInputElement>(null),
    docs = useRef<HTMLInputElement>(null),
    shelf = useShelf();
  async function add(files: File[]) {
    if (!files.length || loading) return;
    hold(true);
    tell("");
    const good: Pending[] = [],
      bad: string[] = [],
      room = maxFiles - list.length;
    if (files.length > room)
      bad.push("Mỗi tin gửi tối đa " + maxFiles + " ảnh hoặc tệp.");
    // One at a time: several phone photos at once can use up the memory.
    for (const f of files.slice(0, room)) {
      const done = await prepare(f);
      if (typeof done === "string") bad.push(done);
      else good.push(done);
    }
    set((old) => [...old, ...good].slice(0, maxFiles));
    tell(bad.join(" "));
    hold(false);
  }
  const pick = (
    ref: typeof photos,
    accept: string,
    label: string,
  ): ReactNode => (
    <input
      ref={ref}
      type="file"
      hidden
      multiple
      accept={accept}
      aria-label={label}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        // The same file can be picked again after it was removed.
        e.target.value = "";
        void add(files);
      }}
    />
  );
  return {
    list,
    loading,
    add,
    restore: set,
    clear: () => {
      set([]);
      tell("");
    },
    pickPhoto: () => photos.current?.click(),
    pickFile: () => docs.current?.click(),
    record: () => record(true),
    // Files first, message after: a message never names a missing file.
    save: async (items: Pending[]): Promise<FileRef[] | null> => {
      try {
        for (const p of items) await shelf.put(p.file.id, p.blob);
        return items.map((p) => p.file);
      } catch {
        tell("Chưa lưu được ảnh hoặc tệp. Kiểm tra bộ nhớ hoặc kết nối.");
        return null;
      }
    },
    tray: (
      <>
        {pick(photos, "image/*", "Chọn ảnh")}
        {pick(
          docs,
          documents.map((d) => "." + d).join(",") + ",audio/*",
          "Chọn tệp",
        )}
        {(!!list.length || loading || error) && (
          <div className="cr-tray">
            {!!list.length && (
              <ul>
                {list.map((p) => (
                  <li key={p.file.id}>
                    <Preview p={p} />
                    <button
                      type="button"
                      aria-label="Bỏ tệp này"
                      onClick={() => set(list.filter((x) => x !== p))}
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {loading && <small role="status">Đang chuẩn bị ảnh…</small>}
            {error && <small role="alert">{error}</small>}
            {!!list.length && <small>{shelf.note}</small>}
          </div>
        )}
        {recording && (
          <Recorder
            close={() => record(false)}
            done={(p) => {
              set((old) => [...old, p].slice(0, maxFiles));
              record(false);
            }}
            choose={() => {
              record(false);
              docs.current?.click();
            }}
          />
        )}
      </>
    ),
  };
}
function Preview({ p }: { p: Pending }) {
  const url = useFile(p.file, p.blob),
    f = p.file;
  if (f.kind === "photo")
    return url ? (
      // eslint-disable-next-line @next/next/no-img-element -- from this device
      <img src={url} alt="Ảnh sắp gửi" />
    ) : (
      <span className="cr-tray-wait" />
    );
  return (
    <span className="cr-tray-file">
      {f.kind === "voice" ? <Mic size={16} /> : <FileText size={16} />}
      <span>
        {f.kind === "voice" ? "Ghi âm" : f.name}
        <small>
          {f.kind === "voice" && f.seconds
            ? minutes(f.seconds)
            : weight(f.size)}
        </small>
      </span>
    </span>
  );
}

// Every phone plays the first of these; the others are what older ones write.
const formats = ["audio/mp4", "audio/webm;codecs=opus", "audio/ogg"];
function Recorder({
  close,
  done,
  choose,
}: {
  close: () => void;
  done: (p: Pending) => void;
  choose: () => void;
}) {
  const [on, start] = useState(false),
    [asking, wait] = useState(false),
    [seconds, count] = useState(0),
    [error, tell] = useState(""),
    [made, keep] = useState<Pending | null>(null),
    active = useRef<MediaRecorder | null>(null),
    alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      active.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(() => {
    if (!on) return;
    const from = Date.now(),
      timer = setInterval(() => {
        const past = Math.floor((Date.now() - from) / 1000);
        count(Math.min(past, maxSeconds));
        if (past >= maxSeconds && active.current?.state === "recording")
          active.current.stop();
      }, 250);
    return () => clearInterval(timer);
  }, [on]);
  async function begin() {
    tell("");
    keep(null);
    count(0);
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return tell(
        "Trang này chưa dùng được micro. Bạn ghi âm bằng ứng dụng của máy rồi chọn tệp.",
      );
    let stream: MediaStream | undefined;
    wait(true);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Closed while the phone was still asking for permission.
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop());
      const mimeType = formats.find((f) => MediaRecorder.isTypeSupported(f)),
        r = new MediaRecorder(stream, {
          ...(mimeType ? { mimeType } : {}),
          audioBitsPerSecond: 48000,
        }),
        parts: Blob[] = [],
        from = Date.now();
      active.current = r;
      r.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        start(false);
        const type = soundOf(r.mimeType || mimeType || ""),
          blob = new Blob(parts);
        if (!type || !blob.size)
          return tell("Chưa ghi được âm thanh. Bạn thử lại nhé.");
        keep({
          blob,
          file: {
            kind: "voice",
            id: crypto.randomUUID(),
            size: blob.size,
            type,
            seconds: Math.min(
              maxSeconds,
              Math.max(1, Math.round((Date.now() - from) / 1000)),
            ),
          },
        });
      };
      r.start();
      start(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (alive.current)
        tell("Không dùng được micro. Kiểm tra quyền micro của trình duyệt.");
    } finally {
      if (alive.current) wait(false);
    }
  }
  return (
    <Modal label="Ghi âm" close={close}>
      <div className="cr-rec">
        <strong role="timer">{minutes(seconds)}</strong>
        {on ? (
          <button
            type="button"
            className="cr-rec-on"
            onClick={() => active.current?.stop()}
          >
            <Square size={18} />
            Dừng
          </button>
        ) : (
          <button type="button" disabled={asking} onClick={begin}>
            <Mic size={18} />
            {made ? "Ghi lại" : "Bắt đầu ghi"}
          </button>
        )}
        {made && !on && <Listen key={made.file.id} p={made} />}
        {error && <p role="alert">{error}</p>}
        <small>
          Tối đa {maxSeconds / 60} phút. Chưa gửi ngay: bạn nghe lại, thêm vào
          tin rồi mới bấm Gửi.
        </small>
      </div>
      <div className="cw-actions cr-bottom">
        <button type="button" onClick={choose}>
          Chọn tệp có sẵn
        </button>
        <button
          type="button"
          className="vc-send"
          disabled={!made || on}
          onClick={() => made && done(made)}
        >
          Thêm vào tin
        </button>
      </div>
    </Modal>
  );
}
function Listen({ p }: { p: Pending }) {
  const url = useFile(p.file, p.blob);
  return url ? <audio controls src={url} aria-label="Nghe lại" /> : null;
}
