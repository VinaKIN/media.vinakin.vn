import type { Op, Actor, Config, Trip } from "./logic/routes";
import type { Customer, Link } from "./logic/summary";
export const endpoints: Record<Op["action"], string> = {
  plan: "route.plan",
  submit: "route.submit",
  decide: "route.decide",
  extra: "route.extra",
  finish: "route.finish",
  expense: "expense.submit",
  review: "visit.review",
  in: "visit.checkin",
  out: "visit.checkout",
  link: "visit.link",
};
export type Snapshot = {
  actor: Actor;
  scope: string;
  today: string;
  notice: string;
  days: number;
  config: Config;
  routes: Trip[];
  staff: { id: string; name: string }[];
  links: Link[];
  clients: Customer[];
  validUntil: string;
};
