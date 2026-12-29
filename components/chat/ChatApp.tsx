"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { CircleAlert, RefreshCw, MessagesSquare, Link2 } from "lucide-react";
import { useTheme } from "../crm/Appearance";
import { HeaderPanel, HeaderTools, SuiteBrand } from "../crm/SuiteHeader";
import { LauncherMenu } from "../crm/Launcher";
import { useGroup } from "../crm/useGroup";
import { can, positions, titles } from "../../lib/group/model";
import { meOf, person, personas } from "../../lib/group/chat-people";
import { LiveInbox } from "./LiveInbox";
import { Desk } from "./rooms/Desk";
import { useDevice } from "./rooms/store";
import { useBack, useCleanHistory } from "./useBack";
import { usePhoneKeyboard } from "./usePhoneKeyboard";
import { ZaloChannelPanel } from "./ZaloChannelPanel";

type InboxProps = {
  live?: boolean;
  portable?: boolean;
  showDetails?: boolean;
  selected?: string;
};
const personKey = "vk.chat.person";
function subscribe(f: () => void) {
  window.addEventListener("vk-group", f);
  window.addEventListener("pageshow", f);
  return () => {
    window.removeEventListener("vk-group", f);
    window.removeEventListener("pageshow", f);
  };
}
const saved = () => {
  try {
    return sessionStorage.getItem(personKey);
  } catch {
    return null;
  }
};

export default function ChatApp({
  live = false,
  portable = false,
  selected,
  showDetails = false,
}: InboxProps) {
  const {
    current: v,
    send,
    error,
    refresh,
    switchRole,
    busy,
  } = useGroup(live, false, "vk.chat.position");
  const [light, toggleTheme] = useTheme();
  const app = useRef<HTMLDivElement>(null);
  usePhoneKeyboard(app);
  const chosen = useSyncExternalStore(subscribe, saved, () => null),
    me = v && meOf(v.position, chosen),
    device = useDevice();
  const [inboxTarget, setInboxTarget] = useState<HTMLSpanElement | null>(null);
  const [searching, setSearch] = useState(false);
  const [zaloOpen, setZaloOpen] = useState(false);
  const start = selected ? (showDetails && !live ? "details" : "room") : "auto";
  const [pane, show] = useState<"auto" | "list" | "room" | "details">(start);
  useCleanHistory();
  useBack(pane === "room" || pane === "details", () => show("list"));
  useBack(pane === "details", () => show("room"));
  return (
    <div
      ref={app}
      className={
        "vc-app " +
        (light ? "vc-day" : "vc-dark") +
        " pane-" +
        pane +
        (live || device.panel ? "" : " cr-nopanel") +
        (live
          ? ""
          : (device.roomy ? " vc-roomy" : "") +
            " cr-size-" +
            device.size +
            " cr-wall-" +
            device.wall)
      }
    >
      <LauncherMenu chat portable={portable} light={light} previews={!live} />
      <header className="vc-top vn-head">
        <SuiteBrand>
          <h1>VINAKIN CHAT</h1>
        </SuiteBrand>
        <HeaderTools
          center={live ? undefined : portable ? "settings.html" : "/settings"}
          light={light}
          toggle={toggleTheme}
          search={
            !live && v
              ? {
                  label: "Tìm tin nhắn, công việc, tài liệu…",
                  run: () => setSearch(true),
                }
              : undefined
          }
          bell={
            !live && v && me ? (
              <span className="vn-chat-alert" ref={setInboxTarget} />
            ) : undefined
          }
          extras={
            <>
              {v && can(v, "internal") && can(v, "message") && (
                <button type="button" onClick={() => setZaloOpen(true)}>
                  <Link2 size={17} />
                  Chăm sóc khách hàng · Zalo
                </button>
              )}
              {live && (
                <button type="button" onClick={refresh}>
                  <RefreshCw size={17} />
                  Tải lại tin nhắn
                </button>
              )}
              <a href={portable ? "business.html" : "/crm/workspace"}>
                <MessagesSquare size={17} />
                CRM Kinh doanh
              </a>
            </>
          }
          account={
            v && me ? (
              <HeaderPanel
                title="Tài khoản"
                account={
                  live
                    ? ""
                    : me.name
                        .split(" ")
                        .slice(-2)
                        .map((x) => x[0])
                        .join("")
                        .toUpperCase()
                }
              >
                {live ? (
                  <strong>{titles[v.position]}</strong>
                ) : (
                  <label>
                    Vai trò · Bản demo
                    <select
                      aria-label="Vai trò demo trong Chat"
                      disabled={busy}
                      value={me.id}
                      onChange={(e) => {
                        const next = person(e.target.value);
                        if (!next?.role) return;
                        try {
                          sessionStorage.setItem(personKey, next.id);
                        } catch {}
                        e.currentTarget
                          .closest<HTMLElement>("[popover]")
                          ?.hidePopover();
                        switchRole(next.role);
                        setSearch(false);
                        setZaloOpen(false);
                        show(start);
                      }}
                    >
                      {positions.map((r) => (
                        <optgroup key={r} label={titles[r]}>
                          {personas(r).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                )}
              </HeaderPanel>
            ) : undefined
          }
        />
      </header>
      {zaloOpen && v && can(v, "internal") && can(v, "message") && (
        <ZaloChannelPanel live={live} close={() => setZaloOpen(false)} />
      )}
      {error && (
        <div className="vc-alert" role="alert">
          <CircleAlert size={16} />
          {error}
        </div>
      )}
      {!v || !me ? (
        <p className="vc-empty" role="status">
          {error ? "Hộp thư chưa khả dụng." : "Đang mở hộp thư…"}
        </p>
      ) : live ? (
        <LiveInbox
          v={v}
          busy={busy}
          send={send}
          selected={selected}
          pane={pane}
          show={show}
        />
      ) : (
        <Desk
          inboxTarget={inboxTarget}
          key={me.id}
          base={v}
          me={me}
          busy={busy}
          send={send}
          portable={portable}
          selected={selected}
          device={device}
          pane={pane}
          show={show}
          searching={searching}
          setSearch={setSearch}
          light={light}
          toggleTheme={toggleTheme}
        />
      )}
    </div>
  );
}
