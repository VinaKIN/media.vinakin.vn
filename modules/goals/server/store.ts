import {
  readFile,
  writeFile,
  mkdir,
  rename,
  unlink,
  open,
} from "node:fs/promises";
import path from "node:path";
import {
  staff,
  project,
  reduce,
  uid,
  validFile,
  type Action,
  type State,
} from "../logic/model";
import { seed } from "../logic/seed";
import { z } from "zod";
const dir = path.resolve(".trial", "goals-v1"),
  db = path.join(dir, "state.json");
const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === "ENOENT";
export function local(request: Request) {
  const h = request.headers.get("host") || "",
    o = request.headers.get("origin");
  return (
    process.env.CRM_GROUP_MODE !== "authenticated" &&
    /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h) &&
    (!o || o === "http://" + h || o === "https://" + h)
  );
}
export async function locked<T>(fn: (s: State) => Promise<T>) {
  await mkdir(dir, { recursive: true });
  const lock = path.join(dir, "save.lock");
  const handle = await open(lock, "wx").catch(() => {
    throw Error("Dữ liệu đang được lưu. Hãy thử lại.");
  });
  try {
    let state: State;
    try {
      state = JSON.parse(await readFile(db, "utf8"));
    } catch (e) {
      if (!missing(e)) throw e;
      state = seed();
      await persist(state);
    }
    return await fn(state);
  } finally {
    await handle.close();
    await unlink(lock);
  }
}
async function persist(s: State) {
  const t = path.join(dir, uid() + ".tmp");
  await writeFile(t, JSON.stringify(s));
  await rename(t, db);
}
export function viewer(cookie: string | undefined) {
  return staff.some((x) => x.id === cookie) ? cookie! : "NV01";
}
export async function download(s: State, key: string) {
  const entry = s.goals.flatMap((g) => g.files).find((f) => f.id === key);
  if (!entry || !z.uuid().safeParse(key).success)
    return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await readFile(path.join(dir, key))), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition":
        "attachment; filename*=UTF-8''" + encodeURIComponent(entry.name),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export async function save(s: State, form: FormData, user: string) {
  if (
    String(form.get("version")) !== String(s.version) ||
    form.get("viewer") !== user
  )
    throw Error("Phiên đã thay đổi. Tải lại trang trước khi lưu.");
  const action: Action = JSON.parse(String(form.get("action")));
  const next = reduce(s, action, user);
  const old = new Map(
    s.goals.flatMap((g) => g.files.map((f) => [f.id, f] as const)),
  );
  const added: string[] = [];
  try {
    for (const f of next.goals.flatMap((g) => g.files)) {
      if (!z.uuid().safeParse(f.id).success)
        throw Error("Mã tệp không hợp lệ.");
      if (old.has(f.id)) {
        const original = old.get(f.id)!;
        if (original.name !== f.name || original.size !== f.size)
          throw Error("Tệp đã thay đổi.");
        continue;
      }
      const file = form.get(f.id);
      if (
        !(file instanceof File) ||
        !validFile(f.name) ||
        file.name !== f.name ||
        file.size !== f.size ||
        file.size > 25 * 1024 * 1024
      )
        throw Error("Tệp không hợp lệ hoặc vượt 25 MB.");
      await writeFile(
        path.join(dir, f.id),
        new Uint8Array(await file.arrayBuffer()),
        { flag: "wx" },
      );
      added.push(f.id);
    }
    await persist(next);
  } catch (e) {
    await Promise.allSettled(added.map((k) => unlink(path.join(dir, k))));
    throw e;
  }
  const keep = new Set(next.goals.flatMap((g) => g.files.map((f) => f.id)));
  await Promise.allSettled(
    [...old.keys()]
      .filter((k) => !keep.has(k) && z.uuid().safeParse(k).success)
      .map((k) => unlink(path.join(dir, k))),
  );
  return project(next, user);
}
