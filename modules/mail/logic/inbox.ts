import type { Box } from "../config";
export const accounts = [
  {
    id: "personal",
    name: "Minh Anh",
    initials: "MA",
    email: "minhanh@example.com",
    color: "#d34b29",
  },
  {
    id: "projects",
    name: "Dự án",
    initials: "DA",
    email: "duan@example.com",
    color: "#6a55b5",
  },
] as const;
export type Account = (typeof accounts)[number]["id"];
export type Location = {
  box: Box;
  account?: Account;
  folder?: string;
  label?: string;
};
export type Message = {
  id: string;
  account: Account;
  from: string;
  email: string;
  subject: string;
  body: string;
  time: string;
  box: Exclude<Box, "all" | "starred" | "important">;
  tab: number;
  unread: boolean;
  starred: boolean;
  important: boolean;
  file?: string;
  label?: string;
  folder?: string;
};
export function inBox(m: Message, location: Location) {
  if (location.account && m.account !== location.account) return false;
  if (location.box === "trash" || location.box === "spam")
    return m.box === location.box;
  if (m.box === "trash" || m.box === "spam") return false;
  if (location.folder && m.folder !== location.folder) return false;
  if (location.label && m.label !== location.label) return false;
  if (location.box === "starred") return m.starred;
  if (location.box === "important") return m.important;
  return location.box === "all" || location.box === m.box;
}
export function unreadCount(mail: Message[], account?: Account) {
  return mail.filter((m) => m.unread && inBox(m, { box: "inbox", account }))
    .length;
}
export function normalize(text: string) {
  return text
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d");
}
export function searchMail(mail: Message[], query: string) {
  const q = normalize(query);
  return mail.filter(
    (m) =>
      inBox(m, { box: "all" }) &&
      normalize(
        [
          m.from,
          m.email,
          m.subject,
          m.body,
          m.file,
          accounts.find((a) => a.id === m.account)?.email,
        ].join(" "),
      ).includes(q),
  );
}
