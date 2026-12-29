import { createRoot } from "react-dom/client";
import { JourneyBoard } from "../components/crm/JourneyBoard";
import { customerKey, decodeDirectory } from "../lib/crm/customer-demo";
import { demoNow, roleKey } from "../lib/group/demo";
import { localDay } from "../lib/crm/sales-calc";
import { live, salesKey, roles } from "../lib/crm/sales-model";
import { seedAll } from "../lib/crm/sales-seed-web";
import { mergeDirectory, loadChanges, scope } from "../lib/crm/sales-store";
import { inForce } from "../modules/settings/public";
import { z } from "zod";
import {PreviewDock} from "../modules/hub/Dock";

// Only the standalone simulator has vkApiData. Never infer live access from an old Marketing role.
export function mountMarketingJourney() {
  const banner = document.getElementById("greetZ");
  const data = document.getElementById("vkApiData");
  if (!banner || !data) return;
  const preview = z.object({ demo: z.literal(true), role: z.literal("admin") });
  function offlinePreview() {
    if (location.protocol !== "file:") return false;
    try {
      return preview.safeParse(
        JSON.parse(data?.textContent || "{}")["/api/pages"],
      ).success;
    } catch {
      return false;
    }
  }
  const local = offlinePreview();
  // The public standalone preview has no CRM session or access to account data.
  if (!Reflect.get(window, "vkV5") && !location.pathname.includes("/v5/")) {
    const entry = document.createElement("a");
    entry.href = "marketing.html";
    entry.textContent = "Mở CRM Marketing V10B →";
    entry.style.cssText =
      "display:inline-flex;align-items:center;background:#175bcc;color:white;font-size:15px;font-weight:600;border-radius:10px;padding:10px 16px;margin:12px 0;text-decoration:none";
    banner.after(entry);
  }
  const host = document.createElement("div");
  host.className = "vj-marketing";
  banner.after(host);
  const root = createRoot(host);
  let base: ReturnType<typeof seedAll> | undefined;
  function update() {
    const srv = Reflect.get(window, "SRV");
    host.hidden = true;
    if (
      !local &&
      !preview.extend({ on: z.literal(true) }).safeParse(srv).success
    ) {
      root.render(null);
      return;
    }
    host.hidden = false;
    try {
      const saved = roles.safeParse(
        sessionStorage.getItem(roleKey) ?? "director",
      );
      if (!saved.success || saved.data === "dealer") {
        root.render(null);
        host.hidden = true;
        return;
      }
      const directory = decodeDirectory(localStorage.getItem(customerKey)),
        delta = loadChanges(localStorage.getItem(salesKey));
      if (!directory || !delta) throw Error();
      base ??= seedAll(demoNow);
      const today = localDay(demoNow);
      const all = live({
        ...mergeDirectory(base, directory, today),
        ...delta.rows,
      });
      all.settings = inForce(all.settings, today);
      const db = scope(all, saved.data);
      root.render(
        <>
        <PreviewDock portable marketing />
        {!Reflect.get(window, "vkV5") && <a href="marketing-v10.html#dashboard" style={{display:"inline-flex", alignItems:"center", gap:10, margin:"12px 0", color:"#fff", background:"#155cb9", fontWeight:600, borderRadius:10, padding:"11px 16px", textDecoration:"none"}}>
          Mở CRM Marketing V10 ↗
        </a>}
        <JourneyBoard
          key={saved.data}
          db={db}
          marketing
          now={demoNow}
          today={today}
          href={(id) =>
            "business.html#crm-customers?" +
            new URLSearchParams({ view: id, full: "1", tab: "Tiềm năng" })
          }
        />
        </>,
      );
    } catch {
      root.render(
        <p role="status">
          Không đọc được hồ sơ. Kiểm tra dữ liệu trình duyệt rồi tải lại trang.
        </p>,
      );
    }
  }
  new MutationObserver(update).observe(banner, { childList: true });
  window.addEventListener("pageshow", update);
  window.addEventListener("storage", (event) => {
    if (!event.key || [customerKey, salesKey, roleKey].includes(event.key))
      update();
  });
  update();
}
