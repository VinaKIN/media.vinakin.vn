import { createContext } from "react";
export const InPortableStudio = createContext(false);
export function goalUrl(page?: string) {
  const source = new URL(location.href),
    embedded = source.searchParams.get("studio") === "goals";
  const url = new URL(embedded ? source.href : "/goals", source);
  url.search = "";
  url.hash = "";
  if (embedded) {
    url.searchParams.set("studio", "goals");
    if (source.searchParams.get("role") === "director")
      url.searchParams.set("role", "director");
  }
  if (page) url.searchParams.set("page", page);
  return url;
}
