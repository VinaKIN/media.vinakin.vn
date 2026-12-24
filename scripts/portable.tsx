import { createRoot } from "react-dom/client";
import Catalog from "../components/crm/Catalog";
import { extensions } from "../config/group.config";
import { menu } from "../config/business-menu.config";
const node = document.getElementById("root");
if (!node) throw Error("Missing preview root");
const root = createRoot(node);
function showPage() {
  const [key, search] = location.hash.slice(1).split("?");
  const [slug, legacyTag] = key.split("/");
  if (slug === "crm-chat") {
    const oldView = new URLSearchParams(search).get("view");
    location.replace(
      "chat.html" + (oldView ? "?view=" + encodeURIComponent(oldView) : ""),
    );
    return;
  }
  const item = [...menu, ...extensions].find((m) => m.slug === slug) ?? menu[0];
  const params = new URLSearchParams(search);
  root.render(
    <Catalog
      portable
      key={location.hash}
      slug={item.slug}
      path={item.route}
      view={params.get("view") ?? undefined}
      query={Object.fromEntries(params)}
      selected={params.get("tag") ?? legacyTag}
    />,
  );
  window.scrollTo(0, 0);
}
const popup = ["panel", "key", "pt", "row"];
// The popup only adds its own values to the address. Redrawing the page for
// them would lose the scroll position when Back closes it.
function withoutPopup(url: string) {
  const [key, search] = new URL(url).hash.slice(1).split("?");
  const params = new URLSearchParams(search);
  const open = params.has("panel");
  popup.forEach((name) => params.delete(name));
  return { open, rest: key + "?" + params };
}
window.addEventListener("hashchange", (e) => {
  const before = withoutPopup(e.oldURL),
    after = withoutPopup(e.newURL);
  if ((before.open || after.open) && before.rest === after.rest) return;
  showPage();
});
showPage();
