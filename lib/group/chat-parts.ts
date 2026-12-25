import { z } from "zod";

// What a message can carry besides its text. Files themselves are kept in
// another place; the message only holds their id and size.
const id = z.string().regex(/^[\w-]{1,64}$/);
const line = (max: number) => z.string().trim().min(1).max(max);

export const maxFiles = 9;
export const maxFile = 10 * 1024 * 1024;
export const maxSeconds = 120;
// Documents people trade on site. Anything a browser could run is left out.
export const documents = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "txt",
  "csv",
  "dwg",
  "dxf",
  "zip",
] as const;
export const sounds = [
  "audio/mp4",
  "audio/webm",
  "audio/ogg",
  "audio/mpeg",
  "audio/wav",
  "audio/aac",
  "audio/3gpp",
] as const;
export const isDocument = (name: string) =>
  documents.some((d) => name.toLowerCase().endsWith("." + d));

const size = z.number().int().min(1).max(maxFile),
  side = z.number().int().min(1).max(4000);
const file = z.discriminatedUnion("kind", [
  // Photos are always redrawn as JPEG before they are sent.
  z.strictObject({ kind: z.literal("photo"), id, size, w: side, h: side }),
  z.strictObject({
    kind: z.literal("voice"),
    id,
    size,
    type: z.enum(sounds),
    seconds: z.number().int().min(1).max(3600).optional(),
  }),
  z.strictObject({
    kind: z.literal("file"),
    id,
    size,
    name: line(120).refine(isDocument),
  }),
]);
export type FileRef = z.infer<typeof file>;

const files = z.strictObject({
  kind: z.literal("files"),
  files: z.array(file).min(1).max(maxFiles),
});
const contact = z.strictObject({
  kind: z.literal("contact"),
  name: line(60),
  job: line(60).optional(),
  phone: z
    .string()
    .regex(/^0\d{9,10}$/)
    .optional(),
});
const place = z.strictObject({
  kind: z.literal("place"),
  project: id,
  name: line(160),
  address: line(200),
});
const mm = z.number().int().min(1).max(20000);
const measure = z.strictObject({
  kind: z.literal("measure"),
  place: line(100),
  rows: z
    .array(
      z.strictObject({
        name: line(60),
        w: mm,
        h: mm,
        count: z.number().int().min(1).max(999),
      }),
    )
    .min(1)
    .max(20),
  note: line(300).optional(),
});
export type Measure = z.infer<typeof measure>;
const taskIn = z.strictObject({
    kind: z.literal("task"),
    text: line(180),
    owner: id,
    due: z.iso.date(),
  }),
  askIn = z.strictObject({
    kind: z.literal("ask"),
    text: line(300),
    to: id,
  });
// What a person sends, and what is kept: the rules fill in the rest.
export const partIn = z.discriminatedUnion("kind", [
  files,
  contact,
  place,
  measure,
  taskIn,
  askIn,
]);
export type PartIn = z.infer<typeof partIn>;
export const part = z.discriminatedUnion("kind", [
  files,
  contact,
  place,
  measure,
  // Whether it is done is kept in the to-do list of the room.
  taskIn.extend({ todo: id }),
  askIn.extend({
    state: z.enum(["wait", "yes", "no"]),
    at: z.iso.datetime().optional(),
    reason: line(200).optional(),
  }),
]);
export type Part = z.infer<typeof part>;
export type PartOf<K extends Part["kind"]> = Extract<Part, { kind: K }>;

export const minutes = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
export const weight = (n: number) =>
  n < 1024 * 1024
    ? Math.max(1, Math.round(n / 1024)) + " KB"
    : (n / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
// Square metres of all windows on a slip, for reading only.
export const area = (rows: Measure["rows"]) =>
  (rows.reduce((n, r) => n + r.w * r.h * r.count, 0) / 1e6)
    .toFixed(2)
    .replace(".", ",") + " m²";
export const windows = (rows: Measure["rows"]) =>
  rows.reduce((n, r) => n + r.count, 0) + " bộ";

// One line for lists, quotes and the project history. No phone number in it.
export function partText(
  p: PartIn | Part | Omit<PartOf<"place">, "project">,
): string {
  switch (p.kind) {
    case "files": {
      const [f] = p.files,
        n = p.files.length;
      if (p.files.every((x) => x.kind === "photo"))
        return n > 1 ? n + " ảnh" : "Ảnh";
      if (n > 1) return n + " tệp";
      return f.kind === "voice"
        ? "Ghi âm" + (f.seconds ? " " + minutes(f.seconds) : "")
        : f.kind === "file"
          ? "Tệp " + f.name
          : "Ảnh";
    }
    case "contact":
      return "Danh thiếp: " + p.name;
    case "place":
      return "Vị trí công trình: " + p.name;
    case "measure":
      return "Phiếu đo: " + p.place + " · " + windows(p.rows);
    case "task":
      return "Giao việc: " + p.text;
    case "ask":
      return "Xin duyệt: " + p.text;
  }
}
// Everything written on it, to copy, share and search.
export function partLines(p: Part): string {
  switch (p.kind) {
    case "files":
      return p.files.map((f) => (f.kind === "file" ? f.name : "")).join(" ");
    case "contact":
      return [p.name, p.job, p.phone].filter(Boolean).join("\n");
    case "place":
      return p.name + "\n" + p.address;
    case "measure":
      return [
        "Phiếu đo ô cửa · " + p.place,
        ...p.rows.map(
          (r) => r.name + ": " + r.w + " × " + r.h + " mm · " + r.count + " bộ",
        ),
        "Tổng " + windows(p.rows) + " · " + area(p.rows),
        ...(p.note ? [p.note] : []),
      ].join("\n");
    default:
      return partText(p);
  }
}
// Opened only when somebody taps it. The page never asks where the phone is.
export const mapUrl = (address: string) =>
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent(address);
