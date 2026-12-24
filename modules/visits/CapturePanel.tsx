"use client";
import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import type { CaptureProps } from "./types";
import type { Fix } from "./logic/routes";
function locate() {
  return new Promise<Fix | undefined>((resolve) => {
    if (!navigator.geolocation) return resolve(undefined);
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => resolve({ lat: c.latitude, lng: c.longitude, accuracy: c.accuracy }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }).catch(() => undefined);
}
function jpeg(el: HTMLVideoElement | ImageBitmap) {
  const w = el instanceof HTMLVideoElement ? el.videoWidth : el.width,
    h = el instanceof HTMLVideoElement ? el.videoHeight : el.height;
  if (!w || !h) throw Error();
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, 1280 / Math.max(w, h));
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error();
  ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
  const file = canvas.toDataURL("image/jpeg", 0.76);
  if (file.length > 1600000) throw Error();
  return file;
}
export function CapturePanel({ mode, value, onChange }: CaptureProps) {
  const receipt = mode === "expense";
  const video = useRef<HTMLVideoElement>(null),
    active = useRef<MediaStream | null>(null),
    generation = useRef(0);
  const [live, show] = useState(false),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  function stop() {
    generation.current++;
    active.current?.getTracks().forEach((t) => t.stop());
    active.current = null;
    if (video.current) video.current.srcObject = null;
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) {
        stop();
        show(false);
        wait(false);
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, []);
  async function start() {
    stop();
    say("");
    wait(true);
    const id = generation.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      if (!video.current || id !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      active.current = stream;
      video.current.srcObject = stream;
      await video.current.play();
      if (id === generation.current) show(true);
    } catch {
      if (id === generation.current) {
        stop();
        show(false);
        say("Chưa mở được camera. Kiểm tra quyền hoặc ghi lý do để quản lý xem xét.");
      }
    } finally {
      wait(false);
    }
  }
  async function take(withPhoto: boolean) {
    let photo: string | undefined;
    if (withPhoto) {
      try {
        photo = jpeg(video.current!);
      } catch {
        say("Chưa chụp được. Hãy thử lại.");
        return;
      }
    }
    stop();
    show(false);
    wait(true);
    const id = generation.current,
      deviceAt = new Date().toISOString();
    say(receipt ? "" : "Đang lấy vị trí một lần…");
    const position = receipt ? undefined : await locate();
    if (id !== generation.current) return;
    onChange({ photo, position, deviceAt, offline: !navigator.onLine });
    say(!receipt && !position ? "Thiếu vị trí. Hãy thử lại hoặc ghi lý do." : "");
    wait(false);
  }
  return (
    <section className="vt-stack vt-box">
      <small>
        {receipt
          ? "Chụp hoặc chọn ảnh chứng từ."
          : mode === "in"
            ? "Chụp mặt tiền hoặc biển hiệu tại điểm ghé."
            : "Chụp kết quả làm việc tại điểm ghé."}{" "}
        Tránh chụp mặt người và thông tin riêng tư.
      </small>
      <video ref={video} hidden={!live} className="vt-photo" muted playsInline aria-label="Camera tại điểm" />
      {/* eslint-disable-next-line @next/next/no-img-element -- local data must never leave the device via an optimizer */}
      {!live && value?.photo && <img alt="Ảnh vừa ghi" className="vt-photo" src={value.photo} />}
      {value?.position && <small>Đã ghi vị trí · Sai số ±{Math.round(value.position.accuracy)} m</small>}
      {message && <span role="status">{message}</span>}
      <button type="button" disabled={busy} onClick={() => (live ? take(true) : start())}>
        <Camera size={16} />
        {live ? (receipt ? "Chụp chứng từ" : "Chụp ảnh và ghi GPS") : value ? "Chụp lại" : "Mở camera"}
      </button>
      {live && (
        <button
          type="button"
          onClick={() => {
            stop();
            show(false);
          }}
        >
          Tắt camera
        </button>
      )}
      {receipt ? (
        <label>
          Chọn chứng từ
          <input
            type="file"
            accept="image/jpeg,image/png"
            disabled={busy || live}
            onChange={async (e) => {
              const f = e.currentTarget.files?.[0];
              if (!f) return;
              wait(true);
              try {
                if (f.size > 10000000 || !["image/jpeg", "image/png"].includes(f.type)) throw Error();
                const img = await createImageBitmap(f);
                try {
                  onChange({ photo: jpeg(img), deviceAt: new Date().toISOString(), offline: false });
                  say("");
                } finally {
                  img.close();
                }
              } catch {
                say("Chọn ảnh JPG hoặc PNG dưới 10 MB.");
              } finally {
                wait(false);
              }
            }}
          />
        </label>
      ) : (
        <button type="button" disabled={busy} onClick={() => take(false)}>
          Thiếu ảnh · Ghi GPS và giải trình
        </button>
      )}
    </section>
  );
}
