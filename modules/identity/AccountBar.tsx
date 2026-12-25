"use client";
import Link from "next/link";
import { positionNames, type Position } from "./types";
import { leave } from "./client";

// Dải trên cùng của mọi trang khi có phiên thật: ai đang dùng, vai trò nào, đường ra.
export function AccountBar({ name, role, csrf }: { name: string; role: Position; csrf: string }) {
  return (
    <>
      <meta name="vk-csrf" content={csrf} />
      <div className="id-bar" role="region" aria-label="Tài khoản">
        <span>
          <b>{name}</b> · {positionNames[role]}
        </span>
        <Link href="/tai-khoan" prefetch={false}>
          Tài khoản
        </Link>
        <button type="button" onClick={() => void leave()}>
          Đăng xuất
        </button>
      </div>
    </>
  );
}
