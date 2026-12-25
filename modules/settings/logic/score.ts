// Points of a lead. The screen always shows every rule that counted.
import { sameWord } from "./lists";
import type { ScoreRule, Scoring } from "./schema";

export const scoreFields: Record<string, string> = {
  phone: "Điện thoại",
  zalo: "Zalo",
  email: "Email",
  org: "Tổ chức",
  taxId: "Mã số thuế",
  party: "Đối tượng",
  source: "Nguồn",
  campaign: "Chiến dịch",
  city: "Tỉnh, thành",
  building: "Công trình",
  system: "Hệ cửa quan tâm",
  size: "Diện tích",
  budget: "Ngân sách",
  timing: "Thời điểm cần hàng",
  note: "Nhu cầu",
};
export const scoreTests: Record<ScoreRule["test"], string> = {
  has: "Có",
  lacks: "Thiếu",
  is: "Là",
};
type Web = {
  party?: string;
  building?: string;
  project?: string;
  door?: string;
  systems?: string[];
  area?: number;
};
// Leads from a website keep the same facts under the form they filled in.
function valueOf(r: object, field: string): string {
  const v: unknown = Reflect.get(r, field),
    web = Reflect.get(r, "web") as Web | undefined;
  const other =
    field === "building"
      ? (web?.building ?? web?.project)
      : field === "system"
        ? (web?.door ?? web?.systems?.join(", "))
        : field === "size"
          ? web?.area
          : field === "party"
            ? web?.party
            : undefined;
  const found = v || other;
  return found ? String(found).trim() : "";
}
export function scoreOf(r: object, s: Scoring) {
  const lines = s.rules.filter((x) => {
    const v = valueOf(r, x.field);
    return x.test === "has"
      ? !!v
      : x.test === "lacks"
        ? !v
        : !!v && sameWord(v, x.value ?? "");
  });
  const points = lines.reduce((n, x) => n + x.points, 0);
  return {
    points,
    lines,
    level: points >= s.hot ? "Nóng" : points >= s.warm ? "Ấm" : "Lạnh",
  };
}
export const signed = (n: number) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
