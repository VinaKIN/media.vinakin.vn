"use client";
import { useState } from "react";

export function CopyLink() {
  const [state, set] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      set("Đã chép. Mở Chrome hoặc Safari rồi dán vào.");
    } catch {
      set("Không chép được. Bấm giữ thanh địa chỉ để chép liên kết.");
    }
  }
  return (
    <>
      <button type="button" className="id-second" onClick={() => void copy()}>
        Chép liên kết
      </button>
      <p role="status">{state}</p>
    </>
  );
}
