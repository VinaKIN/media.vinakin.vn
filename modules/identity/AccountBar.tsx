"use client";
import Link from "next/link";
import { positionNames, type Position, type Waiting } from "./types";
import { leave } from "./client";

// Dải trên cùng của mọi trang khi có phiên thật: ai đang dùng, vai trò nào, đường ra.
export function AccountBar({ name, role, csrf, waiting }: { name: string; role: Position; csrf: string; waiting: Waiting }) {
  const here = waiting.find((x) => x.role === role)?.n ?? 0;
  const other = waiting.filter((x) => x.role !== role && x.n);
  const note = other.map((x) => positionNames[x.role] + " có " + x.n + " việc chờ").join(", ");
  return (
    <>
      <meta name="vk-csrf" content={csrf} />
      <div className="id-bar" role="region" aria-label="Tài khoản">
        <span>
          <b>{name}</b> · {positionNames[role]}
        </span>
        <Link href="/tai-khoan/duyet" prefetch={false}>
          Chờ duyệt{here > 0 && " (" + here + ")"}
        </Link>
        <Link href="/tai-khoan" prefetch={false} title={note || undefined} aria-label={note ? "Tài khoản. Vai trò " + note : undefined}>
          Tài khoản{!!note && " (" + other.reduce((n, x) => n + x.n, 0) + ")"}
        </Link>
        <button type="button" onClick={() => void leave()}>
          Đăng xuất
        </button>
      </div>
    </>
  );
}
