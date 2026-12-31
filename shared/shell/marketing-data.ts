import { z } from "zod";

// No upgrade, write, or automatic creation of a second room during a lookup.
export function readRoom(version: "v10" | "v10b" | "funnel"): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let missing = false;
    const request = indexedDB.open("vinakin.marketing.preview." + version);
    const fail = () =>
      reject(
        Error("Không đọc được kho dữ liệu Marketing trên trình duyệt này."),
      );
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction?.abort();
    };
    request.onerror = () => (missing ? resolve(null) : fail());
    request.onblocked = fail;
    request.onsuccess = () => {
      const db = request.result;
      try {
        const store = version === "v10b" ? "review" : "preview";
        const tx = db.transaction(store, "readonly");
        const row = tx.objectStore(store).get("room");
        tx.onabort = fail;
        tx.oncomplete = () => resolve(row.result ?? null);
      } catch {
        fail();
      } finally {
        db.close();
      }
    };
  });
}

const row = z.object({
  id: z.string().regex(/^(?:NK|TN|SL)-\d+$/),
  name: z.string().min(1).max(500),
  brand: z.string().max(240),
  stage: z.int().min(0).max(6),
  owner: z.string().max(100),
  region: z.string().max(240).optional(),
  source: z.string().max(240).optional(),
  interest: z.string().max(500).optional(),
  intake: z
    .object({
      company: z.string().max(240).optional(),
      phone: z.string().max(80).optional(),
      email: z.string().max(240).optional(),
    })
    .optional(),
  place: z.object({
    ward: z.string().max(240).optional(),
    project: z.string().max(240).optional(),
  }).optional(),
  due: z.number(),
  callAt: z.number().optional(),
  referral: z
    .object({ sentAt: z.number(), accepted: z.number().optional() })
    .optional(),
});
const saved = z.object({
  state: z.object({
    began: z.number(),
    minutes: z.number(),
    leads: z.array(z.unknown()),
  }),
});
export const clockStart = Date.parse("2026-12-28T09:00:00+07:00");
export const viewKey = "vk.mkt.seat.v10";

// The shared Sales preview uses Hoàng Anh. No default team / dealer assignment.
export function sharedSeat(role: string) {
  return role === "director"
    ? "Giám đốc"
    : role === "sale"
      ? "Hoàng Anh"
      : null;
}
export function handoffs(raw: unknown, role: string, wall = Date.now()) {
  const seat = sharedSeat(role);
  const room = saved.safeParse(raw);
  if (!seat || !room.success) return [];
  const { began, minutes, leads } = room.data.state;
  const now = clockStart + Math.max(0, wall - began) + minutes * 60000;
  return leads.flatMap((item) => {
    const read = row.safeParse(item);
    if (!read.success) return [];
    const r = read.data;
    if (r.stage < 4 || (role === "sale" && r.owner !== seat)) return [];
    const late =
      (r.referral &&
        r.referral.accepted === undefined &&
        now >= r.referral.sentAt + 86400000) ||
      (r.callAt !== undefined ? r.callAt < now : r.stage < 6 && r.due < now);
    return [
      {
        id: r.id,
        name: r.name,
        brand: r.brand,
        late,
        callAt: r.callAt,
        region: r.region,
        source: r.source,
        interest: r.interest,
        owner: r.owner,
        stage: r.stage,
        company: r.intake?.company,
        project: r.place?.project,
        ward: r.place?.ward,
        phone: r.intake?.phone,
        email: r.intake?.email,
      },
    ];
  });
}

export function overview(raw: unknown, role: string, wall = Date.now()) {
  return handoffs(raw, role, wall).map(({ id, name, brand, late }) => ({
    id,
    name,
    brand,
    late,
  }));
}
export type Handoff = ReturnType<typeof handoffs>[number];
// Only the assigned seat can use an accepted ticket. Never persist the room
// or copy the rest of its contacts into the sales store.
export async function acceptedHandoffs(role: string) {
  const room = await readRoom("v10");
  const seat = sessionStorage.getItem(viewKey + "." + role);
  if (sessionStorage.getItem("vk.group.position") !== role ||
      (seat && seat !== sharedSeat(role))) return [];
  return handoffs(room, role).filter(r => r.stage >= 5);
}
export async function currentHandoff(id: string, role: string) {
  return (await acceptedHandoffs(role)).find(r => "MKT-V10-" + r.id === id);
}
export function matchesHandoff(r: Handoff, term: string) {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replaceAll("đ", "d")
      .trim();
  const number = (s: string) =>
    s.replace(/\D/g, "").replace(/^84(?=\d{9}$)/, "0");
  return (
    norm(
      [r.id, r.name, r.brand, r.email, r.source, r.interest, r.company, r.ward, r.project].join(" "),
    ).includes(norm(term)) ||
    (/^[+\d .()-]+$/.test(term) &&
      number(term).length > 0 &&
      number(r.phone ?? "").includes(number(term)))
  );
}
