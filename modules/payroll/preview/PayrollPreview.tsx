"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTheme } from "../../../components/crm/Appearance";
import { LauncherMenu } from "../../../components/crm/Launcher";
import { SuiteBrand, HeaderTools } from "../../../components/crm/SuiteHeader";
import { Teamspace } from "../../teamspace/public";
import { PayShell } from "../PayShell";
import { RunDesk } from "../run/RunDesk";
import type { Role } from "../run/model";
import { mountDesk } from "./desk";

// Preserve old links to a period, staff member, or form, including links from HOME.
function showTeamspace() {
  const query = new URLSearchParams(window.location.search);
  if (query.get("tab")==="components" || query.has("section")) return "components";
  if (query.get("tour") === "76") return "tour";
  if (query.get("tab") === "run") return "run";
  return ["tab", "role", "period", "view", "metric", "q", "unit", "quick"].some(
    (k) => query.has(k),
  )
    ? "old"
    : "run";
}
function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  return () => window.removeEventListener("popstate", update);
}

export function PayrollPreview({
  portable = false,
  labRole,
}: {
  portable?: boolean;
  labRole?: Role;
}) {
  const existing = useSyncExternalStore(
    subscribe,
    showTeamspace,
    () => "loading",
  );
  if (existing === "loading")
    return <div role="status">Đang mở Tiền lương…</div>;
  if (existing === "components") return <PayShell portable={portable} fixed={labRole??document.querySelector<HTMLMetaElement>('meta[name="pay-catalog-role"]')?.content}/>;
  if (existing === "old" && labRole !== "hr" && labRole !== "employee")
    return <Teamspace app="payroll" portable={portable} labRole={labRole} />;
  if (existing === "tour" && !labRole) return <Desk portable={portable} />;
  return <RunDesk portable={portable} fixed={labRole} />;
}

function Desk({ portable }: { portable: boolean }) {
  const home = portable ? "payroll.html" : "/payroll";
  const [light, toggle] = useTheme();
  const [role, setRole] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<ReturnType<typeof mountDesk> | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const api = mountDesk(host.current, home + "?tab=list", setRole);
    controls.current = api;
    return () => {
      api.dispose();
      controls.current = null;
    };
  }, [home]);
  return (
    <div
      className={"shell ts vk-pay-suite" + (light ? " light" : " vk-pay-night")}
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100dvh",
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      <LauncherMenu
        suite="payroll"
        portable={portable}
        light={light}
        showDock={false}
      />
      <header className="ts-head vn-head" style={{ flexShrink: 0 }}>
        <SuiteBrand href={home}>
          <span>Bảng lương</span>
        </SuiteBrand>
        <HeaderTools
          light={light}
          toggle={toggle}
          search={
            role === 0
              ? {
                  label: "Tìm thành phần lương…",
                  run: () => controls.current?.find(),
                }
              : undefined
          }
          settings={
            role === 3
              ? undefined
              : {
                  label: "Thiết lập Bảng lương",
                  run: () => controls.current?.settings(),
                }
          }
          center={portable ? "settings.html" : "/settings"}
        />
      </header>
      <div
        ref={host}
        className="vk-pay-surface"
        style={{
          minWidth: 0,
          minHeight: 0,
          flex: "1 1 auto",
          overflow: "auto",
        }}
      >
        <div role="status">Đang mở kỳ lương…</div>
      </div>
    </div>
  );
}
