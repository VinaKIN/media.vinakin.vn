import { NextRequest, NextResponse } from "next/server";
import {
  local,
  locked,
  viewer,
  save,
  download,
} from "@/modules/goals/server/store";
import { project, staff } from "@/modules/goals/logic/model";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const deny = () =>
  NextResponse.json(
    { error: "Bản mẫu chỉ dùng trên máy cục bộ." },
    { status: 403 },
  );
const send = (v: unknown) =>
  NextResponse.json(v, { headers: { "Cache-Control": "no-store" } });
export async function GET(r: NextRequest) {
  if (!local(r)) return deny();
  const user = viewer(r.cookies.get("vk-goals")?.value),
    file = r.nextUrl.searchParams.get("file");
  try {
    return await locked<Response>(async (s) =>
      file ? download(s, file) : send(project(s, user)),
    );
  } catch {
    return NextResponse.json(
      { error: "Chưa đọc được dữ liệu mục tiêu." },
      { status: 503 },
    );
  }
}
export async function POST(r: NextRequest) {
  if (!local(r) || r.headers.get("x-goals") !== "1") return deny();
  const user = viewer(r.cookies.get("vk-goals")?.value);
  try {
    const form = await r.formData(),
      profile = form.get("profile");
    if (typeof profile === "string") {
      if (!staff.some((x) => x.id === profile)) return deny();
      const result = await locked(async (s) => send(project(s, profile)));
      result.cookies.set("vk-goals", profile, {
        path: "/goals",
        httpOnly: true,
        sameSite: "strict",
      });
      return result;
    }
    return await locked(async (s) => send(await save(s, form, user)));
  } catch (e) {
    const msg =
      e instanceof Error &&
      /^[\p{L}]/u.test(e.message) &&
      !/(ENOENT|EPERM|EACCES|EINVAL|EEXIST|[A-Z]:\\|JSON|ENOSPC)/i.test(
        e.message,
      )
        ? e.message
        : "Không lưu được. Vui lòng kiểm tra dữ liệu.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
