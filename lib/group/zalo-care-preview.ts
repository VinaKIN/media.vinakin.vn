export type CareRole = "employee" | "manager";
export type CareState = "waiting" | "working" | "closed";
export type CareThread = {
  id: string;
  name: string;
  kind: "private" | "group";
  owner: string;
  projects: string[];
  state: CareState;
  incoming: string[];
  replies: {
    id: string;
    text: string;
    state: "draft" | "approved" | "simulated";
  }[];
  order?: {
    sku: string;
    qty: number;
    state: "suggested" | "confirmed" | "approved";
  };
};
export const sampleProjects = ["CT-MAU-01", "CT-MAU-02", "CT-MAU-03"];
export const samples = (): CareThread[] => [
  {
    id: "KH-MAU-01",
    name: "Khách hàng mẫu 01",
    kind: "private",
    owner: "NV-MAU-01",
    projects: ["CT-MAU-01"],
    state: "waiting",
    incoming: ["Tôi cần báo giá cửa nhôm. RO-MAU x 4"],
    replies: [],
  },
  {
    id: "NH-MAU-02",
    name: "Nhóm công trình mẫu 02",
    kind: "group",
    owner: "NV-MAU-02",
    projects: ["CT-MAU-02", "CT-MAU-03"],
    state: "working",
    incoming: ["Xác nhận lịch khảo sát và số lượng GE-MAU x 2."],
    replies: [],
  },
  {
    id: "KH-MAU-03",
    name: "Khách hàng mẫu 03",
    kind: "private",
    owner: "NV-MAU-01",
    projects: [],
    state: "waiting",
    incoming: ["Cho tôi xin catalogue cửa kính."],
    replies: [],
  },
];
export function filterCare(
  ts: CareThread[],
  q: string,
  f: "all" | CareState | "group",
) {
  const query = q.trim().toLocaleLowerCase("vi");
  return ts.filter(
    (t) =>
      (f === "all" || (f === "group" ? t.kind === "group" : t.state === f)) &&
      `${t.name} ${t.owner} ${t.projects.join(" ")}`
        .toLocaleLowerCase("vi")
        .includes(query),
  );
}
export function addDraft(
  t: CareThread,
  role: CareRole,
  id: string,
  text: string,
): CareThread | null {
  const clean = text.trim();
  if (
    role !== "employee" ||
    !clean ||
    clean.length > 2000 ||
    t.replies.some((r) => r.id === id)
  )
    return null;
  return {
    ...t,
    state: "working",
    replies: [...t.replies, { id, text: clean, state: "draft" }],
  };
}
export function replyStep(
  t: CareThread,
  role: CareRole,
  id: string,
  action: "approve" | "simulate",
): CareThread | null {
  const r = t.replies.find((x) => x.id === id);
  if (
    !r ||
    !(action === "approve"
      ? role === "manager" && r.state === "draft"
      : role === "employee" && r.state === "approved")
  )
    return null;
  return {
    ...t,
    state: "working",
    replies: t.replies.map((x) =>
      x.id === id
        ? { ...x, state: action === "approve" ? "approved" : "simulated" }
        : x,
    ),
  };
}
export function suggestOrder(t: CareThread, role: CareRole): CareThread | null {
  if (role !== "employee" || t.order) return null;
  const mentions = [
    ...t.incoming
      .join("\n")
      .matchAll(
        /(?:^|\s)(RO-MAU|GE-MAU)\s*x\s*(\d{1,4})(?=$|\s|[.,;:!?](?:$|\s))/gi,
      ),
  ];
  if (mentions.length !== 1 || !Number(mentions[0][2])) return null;
  return {
    ...t,
    order: {
      sku: mentions[0][1].toUpperCase(),
      qty: Number(mentions[0][2]),
      state: "suggested",
    },
  };
}
export function orderStep(t: CareThread, role: CareRole): CareThread | null {
  if (!t.order) return null;
  if (t.order.state === "suggested" && role === "employee")
    return { ...t, order: { ...t.order, state: "confirmed" } };
  if (t.order.state === "confirmed" && role === "manager")
    return { ...t, order: { ...t.order, state: "approved" } };
  return null;
}
