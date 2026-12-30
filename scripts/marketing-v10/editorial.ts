import { z } from "zod";
import type { Marketing } from "./suite";
import type { Seat } from "./operations";

const short = z.string().trim().max(150);
const required = short.min(1);
const count = z.int().min(0).max(1e12);
export const imageLimit = 1024 * 1024;
const image = z.strictObject({
  type: z.literal("image"),
  name: required,
  url: z
    .string()
    .max(4 * Math.ceil(imageLimit / 3) + 24)
    .regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
    .refine((src) =>
      /^(data:image\/png;base64,iVBORw0KGgo|data:image\/jpeg;base64,\/9j\/|data:image\/webp;base64,UklGR.{6}XRUJQ)/.test(
        src,
      ),
    ),
});
const seo = z
  .strictObject({
    type: z.literal("seo"),
    site: required,
    date: z.iso.date(),
    query: short,
    url: z.string().trim().max(2048),
    clicks: count,
    views: count,
    position: z.number().min(0).max(1e6),
  })
  .refine((r) => !!(r.query || r.url));
const article = z.strictObject({
  type: z.literal("article"),
  sourceId: short,
  title: required,
  body: z.string().trim().max(5000),
  channel: required,
  topic: short,
  keyword: short,
  previous: z.strictObject({
    status: short,
    reach: count,
    clicks: count,
    scheduled: short,
  }),
});
export const contentItem = z.discriminatedUnion("type", [article, image, seo]);
export type ContentItem = z.infer<typeof contentItem>;
export type Media = z.infer<typeof image> & { id: string };
export type SeoRow = z.infer<typeof seo>;
export type Origin = z.infer<typeof article>["previous"];
export type Preview = { label: string; issue: string; item?: ContentItem };
export const dayVN = (time: number) =>
  new Date(time + 7 * 3600000).toISOString().slice(0, 10);
export const minuteVN = (time: number) =>
  new Date(time + 7 * 3600000).toISOString().slice(0, 16);
export const traffic = (rows: Marketing["posts"]) =>
  rows
    .filter((p) => p.status === "Đã đăng thử")
    .reduce(
      (a, p) => ({
        clicks: a.clicks + p.clicks,
        reach: a.reach + p.reach,
        total: a.total + 1,
      }),
      { clicks: 0, reach: 0, total: 0 },
    );

const clean = (s: string) =>
  s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
function keys(item: ContentItem) {
  if (item.type === "image") return ["image:" + item.url];
  if (item.type === "seo")
    return [
      JSON.stringify([
        clean(item.site),
        item.date,
        clean(item.query),
        item.url,
      ]),
    ];
  return postKeys(item);
}
function postKeys(p: { title: string; body: string; sourceId?: string }) {
  const ids = ["title:" + clean(p.title)];
  if (p.sourceId) ids.push("id:" + p.sourceId);
  if (p.body.trim()) ids.push("body:" + clean(p.body));
  return ids;
}
// Dùng cùng một phép đối chiếu khi xem trước và khi ghi trong giao dịch.
export function duplicateCheck(m: Marketing) {
  const existing = new Set([
    ...m.posts.flatMap(postKeys),
    ...(m.media ?? []).flatMap(keys),
    ...(m.seoRows ?? []).flatMap(keys),
  ]);
  const pending = new Set<string>();
  return (item: ContentItem) => {
    const ids = keys(item);
    if (ids.some((k) => existing.has(k))) return "Trùng trong CRM";
    if (ids.some((k) => pending.has(k))) return "Trùng trong lô";
    ids.forEach((k) => pending.add(k));
    return "";
  };
}
const string = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
function channel(row: Record<string, unknown>) {
  const code = string(
    list(row.channels)[0] || row.page || (row.site ? "web" : ""),
  ).toLowerCase();
  if (/^(fb|facebook)/.test(code)) return "Facebook";
  if (/^(yt|youtube)/.test(code)) return "YouTube";
  if (/^(tt|tiktok)/.test(code)) return "TikTok";
  if (/^(za|zalo)/.test(code)) return "Zalo OA";
  if (/^(ig|instagram)/.test(code)) return "Instagram";
  return code.startsWith("web") ? "Website" : "Chưa chọn kênh";
}
export function previewContent(
  m: Marketing,
  seat: Seat,
  loggedIn: boolean,
  read: (key: string) => string | null,
): Preview[] {
  if (seat !== "Marketing" && seat !== "Giám đốc") throw Error("FORBIDDEN");
  if (!loggedIn) throw Error("LOGIN");
  const rows: Preview[] = [],
    check = duplicateCheck(m);
  function add(label: string, value: unknown, problem = "") {
    const parsed = contentItem.safeParse(value);
    if (!parsed.success || problem)
      rows.push({ label, issue: problem || "Thiếu hoặc sai dữ liệu" });
    else rows.push({ label, item: parsed.data, issue: check(parsed.data) });
  }
  function load(key: string, label: string, object = false) {
    const raw = read(key);
    if (!raw) return;
    try {
      const value: unknown = JSON.parse(raw);
      if (object ? record(value).snaps : Array.isArray(value)) return value;
    } catch {
      /* Chỉ báo tên nguồn, không hiển thị nội dung thô. */
    }
    rows.push({ label, issue: "Không đọc được dữ liệu" });
  }
  for (const v of list(load("vk_cc_posts_v2", "Bài viết"))) {
    const r = record(v),
      title = string(r.title) || string(r.planned_title);
    const body =
      string(r.noi_dung) ||
      string(r.html)
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim() ||
      string(r.outline_note) ||
      string(r.hook);
    add(
      title || "Bài chưa có tiêu đề",
      {
        type: "article",
        sourceId: string(r.id) || string(r.cid),
        title,
        body,
        channel: channel(r),
        topic: string(r.cluster_id) || string(r.pillar),
        keyword: string(r.focus_keyword),
        previous: {
          status: string(r.status),
          reach: r.reach ?? 0,
          clicks: r.clicks ?? 0,
          scheduled: string(r.scheduled_at),
        },
      },
      r.archived
        ? "Đã lưu trữ"
        : body.length > 5000
          ? "Nội dung vượt 5.000 ký tự"
          : "",
    );
  }
  for (const v of list(load("vk_cc_imgs", "Thư viện media"))) {
    const r = record(v),
      name = string(r.name);
    add(
      name || "Ảnh chưa đặt tên",
      { type: "image", name, url: r.url },
      !string(r.url).startsWith("data:image/") ? "Ảnh liên kết ngoài" : "",
    );
  }
  const snaps = record(record(load("vk_cc_seo", "SEO website", true)).snaps);
  for (const [site, history] of Object.entries(snaps)) {
    for (const snapshot of list(history)) {
      const snap = record(snapshot);
      for (const v of list(snap.rows)) {
        const r = record(v),
          query = string(r.q),
          url = string(r.u);
        const daily = snap.type === "daily";
        add(site + " · " + (daily ? string(r.d) : query || url), {
          type: "seo",
          site,
          date: daily ? r.d : snap.date,
          query: daily ? "Tổng theo ngày" : query,
          url,
          clicks: r.c ?? 0,
          views: r.i ?? 0,
          position: r.p ?? 0,
        });
      }
    }
  }
  return rows;
}

export function previewSeoFile(
  m: Marketing,
  rows: string[][],
  site: string,
  date: string,
): Preview[] {
  if (
    rows.length < 2 ||
    rows.length > 5001 ||
    !site.trim() ||
    !z.iso.date().safeParse(date).success
  )
    throw Error("INVALID");
  const headers = rows[0].map((h) =>
    h
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase(),
  );
  const col = (re: RegExp) => headers.findIndex((h) => re.test(h));
  const q = col(/truy van|tu khoa|quer(y|ies)/),
    u = col(/^(trang|url|page)|top pages/);
  const c = col(/nhap|click/),
    i = col(/hien thi|impression/),
    p = col(/vi tri|position/),
    d = col(/^(ngay|date)$/);
  if (c < 0 || i < 0 || (q < 0 && u < 0 && d < 0)) throw Error("INVALID");
  const daily = q < 0 && u < 0,
    check = duplicateCheck(m);
  return rows.slice(1).map((row, n) => {
    const query = daily ? "Tổng theo ngày" : string(row[q]),
      url = string(row[u]);
    const item = seo.safeParse({
      type: "seo",
      site,
      date: string(row[d]) || (!daily ? date : ""),
      query,
      url,
      clicks: string(row[c]) ? Number(row[c]) : undefined,
      views: string(row[i]) ? Number(row[i]) : undefined,
      position: Number(string(row[p]).replace(",", ".")),
    });
    const label =
      "Dòng " + (n + 2) + " · " + (query || url || "Thiếu thông tin");
    if (!item.success)
      return { label, issue: "Kiểm tra ngày, nội dung và số liệu" };
    return { label, item: item.data, issue: check(item.data) };
  });
}
