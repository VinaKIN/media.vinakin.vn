import { chosen } from "../../modules/settings/logic/preview-identity";
import { layoutKey, readStudio, defaults, type Layout } from "./layout";
import { accountKey, customTables, operatorAllowed } from "./custom-tables";

export const layoutEvent = "vk-layout-change";
export function activeAdmin() {
  try {
    const who = chosen(sessionStorage);
    if (
      who?.actor !== "admin" ||
      !operatorAllowed(localStorage.getItem(accountKey), who)
    )
      return null;
    const preview = (
      window as Window & {
        vkV5?: {
          mount?: boolean;
          profile?: string;
          current?: () => boolean;
          admin?: boolean;
        };
      }
    ).vkV5;
    if (
      preview &&
      (!preview.mount ||
        !preview.current?.() ||
        preview.profile !== who.id ||
        !preview.admin)
    )
      return null;
    return who;
  } catch {
    return null;
  }
}
export function currentLayout(): Layout {
  try {
    return readStudio(localStorage.getItem(layoutKey)).current;
  } catch {
    return defaults;
  }
}
export function tablesForMenu(state: Layout) {
  try {
    return customTables(
      localStorage.getItem(accountKey),
      chosen(sessionStorage),
      state,
      new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(
        new Date(),
      ),
    );
  } catch {
    return [];
  }
}
export function openStudio() {
  document
    .querySelector<HTMLElement>("#vk-picker:popover-open")
    ?.hidePopover?.();
  window.dispatchEvent(new Event("vk-open-studio"));
}
export function watchLayout(change: () => void) {
  const events = ["pageshow", layoutEvent, "vk-settings-change", "vk-group"];
  events.forEach((n) => window.addEventListener(n, change));
  const storage = (e: StorageEvent) => {
    if (
      e.key === null ||
      [accountKey, layoutKey, "vk.ui.compact.v1"].includes(e.key)
    )
      change();
  };
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener("storage", storage);
    events.forEach((n) => window.removeEventListener(n, change));
  };
}
