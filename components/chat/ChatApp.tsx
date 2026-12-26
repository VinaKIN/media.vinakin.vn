"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown, CircleAlert, RefreshCw, Search } from "lucide-react";
import { ThemeButton, useTheme } from "../crm/Appearance";
import { LauncherButton, LauncherMenu } from "../crm/Launcher";
import { useGroup } from "../crm/useGroup";
import { positions, titles } from "../../lib/group/model";
import { meOf, person, personas } from "../../lib/group/chat-people";
import { LiveInbox } from "./LiveInbox";
import { Desk } from "./rooms/Desk";
import { useDevice } from "./rooms/store";
import { useBack, useCleanHistory } from "./useBack";
import { usePhoneKeyboard } from "./usePhoneKeyboard";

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
  const [searching, setSearch] = useState(false);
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
      <header className="vc-top">
        <div className="vc-brand">
          <span className="vc-logo" aria-hidden />
          <h1>
            VINAKIN <span>CHAT</span>
          </h1>
          <LauncherButton />
        </div>
        {!live && v && (
          <button
            className="cw-search"
            aria-label="Tìm kiếm trong Chat"
            onClick={() => setSearch(true)}
          >
            <Search size={15} />
            <span>Tìm tin nhắn, công việc, tài liệu…</span>
            <kbd>Ctrl K</kbd>
          </button>
        )}
        <div className="vc-controls">
          {!live && <span className="vc-demo">Bản demo</span>}
          {live && (
            <button
              className="vc-icon"
              aria-label="Tải lại tin nhắn"
              onClick={refresh}
            >
              <RefreshCw size={17} />
            </button>
          )}
          <ThemeButton className="vc-icon" light={light} toggle={toggleTheme} />
          {v &&
            me &&
            (live ? (
              <strong>{titles[v.position]}</strong>
            ) : (
              <label className="vc-role">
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
                    switchRole(next.role);
                    setSearch(false);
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
                <ChevronDown size={14} />
              </label>
            ))}
        </div>
      </header>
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
