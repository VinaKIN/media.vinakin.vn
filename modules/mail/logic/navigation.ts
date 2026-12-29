import { boxes, settings, type Box } from "../config";
import { accounts, type Location } from "./inbox";
import type { MarketingOrigin } from "../links";
export function category(value: string | null) {
  return settings.find(([key]) => key === value);
}
export function viewFromUrl(search: string) {
  const args = new URLSearchParams(search);
  const box =
    Object.keys(boxes).find((key): key is Box => key === args.get("box")) ??
    "inbox";
  const account = accounts.find((a) => a.id === args.get("account"))?.id;
  const tab = Number(args.get("tab"));
  return {
    location: { box, account },
    tab: Number.isInteger(tab) && tab >= 0 && tab < 4 ? tab : 0,
  };
}
export function viewUrl(
  location: Location,
  tab: number,
  from?: MarketingOrigin | null,
) {
  const args = new URLSearchParams();
  if (from) args.set("from", from);
  if (location.account) args.set("account", location.account);
  if (location.box !== "inbox") args.set("box", location.box);
  if (tab) args.set("tab", String(tab));
  return args.size ? "?" + args : "";
}
