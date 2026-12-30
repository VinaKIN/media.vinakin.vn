"use client";
import {MemberShortcuts} from "../../shared/ui/MemberShortcuts";
import { SystemLine, useSystemFeed } from "../../shared/ui/SystemNotices";
import { type ReactNode, useId } from "react";
import { Bell, Ellipsis, Monitor, PlusCircle, Search, Settings, UserRound } from "lucide-react";
import { LauncherButton } from "./Launcher";
import { ThemeButton } from "./Appearance";

export function SuiteBrand({ children, href }: { children?: ReactNode; href?: string }) {
  const logo = (
    <>
      <i className="vn-logo" aria-hidden="true" />
      <b>VinaKIN</b>
    </>
  );
  return (
    <>
      <div className="vn-brand">
        <LauncherButton />
        {href ? (
          <a className="vn-mark" aria-label="VinaKIN" href={href}>
            {logo}
          </a>
        ) : (
          <span className="vn-mark">{logo}</span>
        )}
      </div>
      <div className="vn-title">{children}</div>
    </>
  );
}

export function HeaderPanel({
  title,
  children,
  account,
  count = 0,
  actor,isolated,
}: {
  title: string;
  children: ReactNode;
  account?: ReactNode;
  count?: number;
  actor?:string;isolated?:boolean;
}) {
  const id = useId();
  const updates=useSystemFeed(account===undefined?actor:"",isolated);
  if(account===undefined)count+=updates.unread.length;
  return (
    <>
      <button
        type="button"
        className={account !== undefined ? "vn-account" : "vn-bell"}
        aria-label={title + (count ? " · " + count : "")}
        title={title}
        popoverTarget={id}
      >
        {account !== undefined ? account || <UserRound size={19} /> : <Bell size={19} />}
        {count > 0 && <em>{count > 99 ? "99+" : count}</em>}
      </button>
      <div id={id} className="vn-panel" popover="auto" aria-label={title}>
        <strong>{title}</strong>
        {account===undefined&&<SystemLine actor={actor} isolated={isolated}/>}
        {!!account&&<MemberShortcuts/>}
        {children}
      </div>
    </>
  );
}

type Action = { label: string; run: () => void };
type Tools = {
  light: boolean;
  toggle: () => void;
  search?: Action;
  present?: Action;
  create?: Action;
  settings?: Action;
  center?: string;
  bell?: ReactNode;
  account?: ReactNode;
  extras?: ReactNode;
};
export function HeaderTools({
  light,
  toggle,
  search,
  present,
  create,
  settings,
  center,
  bell,
  account,
  extras,
}: Tools) {
  const id = useId();
  const item = (action: Action | undefined, icon: ReactNode, style = "", menu = false) =>
    action && (
      <button
        type="button"
        title={action.label}
        aria-label={action.label}
        className={style}
        onClick={() => {
          if (menu) document.getElementById(id)?.hidePopover();
          action.run();
        }}
      >
        {icon}
        {(menu || style) && <span>{action.label}</span>}
        {style === "vn-find" && !menu && <kbd>Ctrl K</kbd>}
      </button>
    );
  const globalSettings = center ? {label:"Thiết lập hệ thống",run:()=>location.assign(center)} : undefined;
  return (
    <div className="vn-tools">
      {item(search, <Search size={18} />, "vn-find")}
      {item(present, <Monitor size={18} />, "vn-present")}
      <ThemeButton light={light} toggle={toggle} className="vn-mode" />
      {item(create, <PlusCircle size={19} />)}
      {bell}
      {globalSettings && settings ? <>
        <button type="button" title="Thiết lập" aria-label="Thiết lập" popoverTarget={id+"-settings"}><Settings size={19}/></button>
        <div className="vn-panel" popover="auto" id={id+"-settings"} onClick={e=>e.currentTarget.hidePopover()}>
          <strong>Thiết lập</strong>
          <button type="button" onClick={settings.run}>{settings.label==="Thiết lập"?"Thiết lập phân hệ":settings.label}</button>
          <button type="button" onClick={globalSettings.run}>{globalSettings.label}</button>
        </div>
      </> : item(settings ?? globalSettings, <Settings size={19} />)}
      <button
        type="button"
        aria-label="Chức năng khác"
        title="Chức năng khác"
        className="vn-more"
        popoverTarget={id}
      >
        <Ellipsis size={19} />
      </button>
      {account}
      <div
        id={id}
        className="vn-panel vn-overflow"
        popover="auto"
        aria-label="Chức năng khác"
        onClick={(e) => {
          if ((e.target as Element).closest("button,a")) e.currentTarget.hidePopover();
        }}
      >
        <strong>Chức năng khác</strong>
        <div className="vn-small-tools">
          {item(search, <Search size={18} />, "", true)}
          {item(present, <Monitor size={18} />, "", true)}
          <button type="button" onClick={toggle}>
            {light ? "Bật giao diện tối" : "Bật giao diện sáng"}
          </button>
          {item(create, <PlusCircle size={18} />, "", true)}
          {item(settings, <Settings size={18} />, "", true)}
          {item(globalSettings, <Settings size={18} />, "", true)}
        </div>
        {extras}
      </div>
    </div>
  );
}
