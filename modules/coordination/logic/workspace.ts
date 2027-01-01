// Hai sổ thử có danh sách nhân viên khác nhau. Chỉ nối các vai trò đã xác định.
const matches = [
  [0, "manager"],
  [2, "director"],
  [6, "accounting"],
] as const;
export type Section = "work" | "process" | "studio" | "goals" | "linked";
export function actorFor(role: string) {
  return matches.find((pair) => pair[1] === role)?.[0];
}
export function sections(actor: number | undefined) {
  const role = matches.find((pair) => pair[0] === actor)?.[1];
  return {
    process: role === "manager" || role === "director" ? "?studio=map&role=" + role : "",
    work: role ? "?tab=desk&role=" + role : "",
    studio:
      role === "manager" || role === "director"
        ? "?studio=home&role=" + role
        : "",
    goals: actor === undefined ? "" : "?studio=goals&actor=" + actor,
    linked: actor === undefined ? "" : "?actor=" + actor,
  };
}
export function goalHref(portable: boolean, search: string) {
  const params = new URLSearchParams(search);
  if (params.get("studio") === "goals") params.delete("studio");
  if (params.get("tab") === "goals") params.delete("tab");
  return (portable ? "goal.html" : "/goal") + (params.size ? "?" + params : "");
}
