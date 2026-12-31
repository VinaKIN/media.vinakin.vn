import { areas, canVisit, type primarySections } from "./navigation";

type Area = (typeof primarySections)[number];
export type Entry = {
  title: string;
  target: {
    tab: keyof typeof areas;
    section?: string;
    box?: string;
    life?: string;
  };
  hr?: boolean;
};

export const sections: Record<Area, Entry[]> = {
  dashboard: [
    { title: "Tổng quan nhân sự", target: { tab: "dashboard" } },
    {
      title: "Việc cần xử lý hôm nay",
      target: { tab: "dashboard", section: "today" },
    },
    {
      title: "Bản đồ phân bổ nhân sự",
      target: { tab: "dashboard", section: "distribution" },
      hr: true,
    },
    {
      title: "Biến động nhân sự",
      target: { tab: "dashboard", section: "movement" },
      hr: true,
    },
    { title: "Cảnh báo thông minh", target: { tab: "alerts" } },
  ],
  proposals: [
    { title: "Chờ tôi duyệt", target: { tab: "proposals", box: "4" } },
    { title: "Đề xuất của tôi", target: { tab: "proposals", box: "2" } },
    { title: "Theo dõi tiến trình", target: { tab: "proposals", box: "3" } },
    {
      title: "Yêu cầu dịch vụ nhân sự",
      target: { tab: "proposals", section: "services" },
    },
    { title: "Lịch sử xử lý", target: { tab: "proposals", box: "5" } },
  ],
  list: [
    { title: "Hồ sơ nhân sự 360°", target: { tab: "list" } },
    { title: "Hợp đồng và phụ lục", target: { tab: "contracts" } },
    { title: "Tiếp nhận và thử việc", target: { tab: "board" } },
    { title: "Điều chuyển và bổ nhiệm", target: { tab: "changes" } },
    {
      title: "Năng lực và chứng chỉ",
      target: { tab: "list", life: "skills" },
      hr: true,
    },
    { title: "Tài sản và bảo hộ", target: { tab: "equipment" } },
    { title: "Nghỉ việc và bàn giao", target: { tab: "exit" } },
  ],
  groups: [
    { title: "Danh sách nhóm", target: { tab: "groups" } },
    { title: "Sơ đồ tổ chức", target: { tab: "org" } },
    {
      title: "Định biên nhân sự",
      target: { tab: "groups", life: "capacity" },
      hr: true,
    },
    {
      title: "Phân bổ nhân lực",
      target: { tab: "groups", section: "allocation" },
      hr: true,
    },
    {
      title: "Nhân sự thay thế",
      target: { tab: "groups", section: "relief" },
      hr: true,
    },
  ],
};

export function availableSections(area: Area, role: string) {
  return sections[area].filter(
    (item) => canVisit(item.target.tab, role) && (!item.hr || role === "hr"),
  );
}

export function currentSection(
  area: Area,
  tab: string,
  params: URLSearchParams,
  role: string,
) {
  const entries = availableSections(area, role).filter(
    (e) => e.target.tab === tab,
  );
  const section = params.get("section");
  if (section) return entries.find((e) => e.target.section === section);
  const life = params.get("life");
  return (
    (life && entries.find((e) => e.target.life === life)) ||
    entries.find(
      (e) =>
        !e.target.section &&
        !e.target.life &&
        (e.target.box || "") === (params.get("box") || ""),
    )
  );
}
