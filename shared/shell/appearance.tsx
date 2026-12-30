"use client";
import { useSyncExternalStore } from "react";
import {
  appNames,
  defaults,
  layoutKey,
  menu,
  palettes,
  readStudio,
  type AppKey,
  type Layout,
} from "./layout";
import { watchLayout } from "./preview";
import { SuiteProfileLink } from "../ui/PersonImage";

function raw() {
  try {
    return localStorage.getItem(layoutKey);
  } catch {
    return null;
  }
}
export function useLayout(enabled = true) {
  const data = useSyncExternalStore(
    watchLayout,
    enabled ? raw : () => null,
    () => null,
  );
  try {
    return data ? readStudio(data).current : defaults;
  } catch {
    return defaults;
  }
}
export function PinnedProfile({ portable }: { portable: boolean }) {
  const prefs = useLayout(portable);
  return menu(prefs, "people")?.hidden ? null : (
    <SuiteProfileLink portable={portable} />
  );
}
export function MenuLink({
  id,
  href,
  name,
  className,
}: {
  id: AppKey;
  href: string;
  name: string;
  className?: string;
}) {
  const entry = menu(useLayout(), id);
  return entry?.hidden ? null : (
    <>
      <a href={href} className={className}>
        {entry && entry.name !== appNames[id] ? entry.name : name}
      </a>
      {id === "people" && href === "people.html" && (
        <SuiteProfileLink portable />
      )}
    </>
  );
}
// Only palette constants and validated raster data enter the stylesheet.
export function paint(value: Layout) {
  const [, light, dark] = palettes[value.palette];
  return (
    (value.palette === "blue"
      ? ""
      : `
    :root {--vk-tone:${light}}
    html[data-theme="dark"],.shell:not(.light),.vc-app:not(.vc-day) {--vk-tone:${dark}}
    :root :is(.vn-head,.vm-header,#app .sidebar .identity,#app main>header) {border-bottom:3px solid var(--vk-tone)!important}
    :root :is(.vn-head,#vk-picker,.sc-main,.vm-header) {--vn-blue:var(--vk-tone);--pick-blue:var(--vk-tone);--blue:var(--vk-tone)}
    :root :is(.vn-head,.vm-header,#app .identity) :is(.vk-switch,.vm-launcher,.gridicon) {color:var(--vk-tone)!important}
    #vk-picker .vk-app[aria-current="page"]{box-shadow:inset 3px 0 var(--vk-tone)}
    `) +
    (value.logo
      ? `
    :root :is(.vn-head .vn-logo, #app .brandMark,.vm-brand>a>svg) {background:white url("${value.logo}") center/contain no-repeat!important}
    :root .vm-brand>a>svg>* {visibility:hidden}
    `
      : "")
  );
}
