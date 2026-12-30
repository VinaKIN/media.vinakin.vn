import { activeAdmin } from "../../shared/shell/preview";
import { accountKey } from "../../shared/shell/custom-tables";
import { settingsStorage } from "./logic/grid-density";
import {
  accounts,
  chosen,
  key,
  group,
  type Choice,
} from "./logic/preview-identity";
import { operatorSelected } from "./logic/operator-switch";
import {
  files,
  profileOwner,
  usage,
  type Usage,
  type Viewer,
} from "./logic/app-usage";
import type { Registry } from "./logic/registry";

export const usageKey = "vk.settings.app-usage.preview.1";
const errorKey = usageKey + ".unavailable";
const route = () => files[location.pathname.split("/").pop() || ""];
export function currentViewer(reg?: Registry, actor?: string): Viewer | null {
  try {
    if (!route()) return null;
    const selected = chosen(sessionStorage);
    const explicit = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      !selected ||
      explicit?.automatic ||
      selected.actor !== explicit?.actor ||
      selected.id !== explicit?.id ||
      explicit.crm !== sessionStorage.getItem(group) ||
      (actor && selected.actor !== actor)
    )
      return null;
    const preview = (
      window as Window & {
        vkV5?: { profile?: string; current?: () => boolean };
      }
    ).vkV5;
    if (preview && (!preview.current?.() || preview.profile !== selected.id))
      return null;
    if (selected.actor === "admin") {
      if (!operatorSelected(sessionStorage, activeAdmin())) return null;
      return {
        id: "TK-VH",
        unit: "VP",
        head: "",
        base: "admin",
        tier: "operator",
      };
    }
    const raw = localStorage.getItem(accountKey);
    if (raw) {
      const snap = JSON.parse(raw);
      const p = snap.db.acPeople[selected.id];
      if (
        snap.schema !== 5 ||
        !p ||
        p.locked ||
        p.id !== selected.id ||
        (p.first && !p.first.verified) ||
        snap.db.acRoles[p.role]?.base !== accounts[selected.actor][1]
      )
        return null;
    }
    const book =
      reg ??
      JSON.parse(localStorage.getItem(settingsStorage) ?? "null")?.registry;
    return profileOwner(book, selected.id, selected.actor);
  } catch {
    return null;
  }
}
export function readEvents() {
  try {
    const parsed = usage
      .array()
      .parse(JSON.parse(localStorage.getItem(usageKey) ?? "[]"));
    return { entries: parsed, warning: !!sessionStorage.getItem(errorKey) };
  } catch {
    return { entries: [], warning: true };
  }
}
function failed() {
  try {
    sessionStorage.setItem(errorKey, "1");
  } catch {}
  window.dispatchEvent(new Event("vk-app-usage"));
}
export function recordUsage(op: Usage["op"], actor?: string, profile?: string) {
  try {
    const app = route(),
      user = currentViewer(undefined, actor);
    if (!app || !user || (profile && profile !== sessionStorageProfile()))
      return;
    const entry = usage.parse({
      ...user,
      app,
      op,
      at: new Date().toISOString(),
    });
    let pending = true;
    const write = () => {
      if (!pending) return;
      pending = false;
      window.removeEventListener("pagehide", write);
      try {
        const rows = usage
          .array()
          .parse(JSON.parse(localStorage.getItem(usageKey) ?? "[]"));
        localStorage.setItem(usageKey, JSON.stringify([entry, ...rows]));
        window.dispatchEvent(new Event("vk-app-usage"));
      } catch {
        failed();
      }
    };
    if (navigator.locks) {
      // A quick navigation can suspend the page before a queued lock is granted.
      window.addEventListener("pagehide", write, { once: true });
      void navigator.locks.request(usageKey, write).catch(write);
    } else write();
  } catch {
    failed();
  }
}
function sessionStorageProfile() {
  return chosen(sessionStorage)?.id;
}
export function observeUsage() {
  if (!route()) return;
  window.addEventListener("pageshow", () => recordUsage("open"));
  if (route() !== "sales") return;
  window.addEventListener("vk-sales-recorded", (event) => {
    const detail = (
      event as CustomEvent<{
        action: string;
        actor: Choice["actor"];
        profile?: string;
      }>
    ).detail;
    if (!detail || !["manager", "sale", "director"].includes(detail.actor))
      return;
    const op = detail.action;
    recordUsage(
      op === "customer" ||
        op === "approve" ||
        op === "import" ||
        op === "submit" ||
        op === "create" ||
        op === "edit"
        ? op
        : "save",
      detail.actor,
      detail.profile,
    );
  });
}
