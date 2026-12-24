import type { Actor, Command, Config, Fix, Trip, Stop, Op } from "./logic/routes";
import type { Customer, Link } from "./logic/summary";
import type { DailyQuery } from "./logic/today";
export type Capture = { photo?: string; position?: Fix; deviceAt: string; offline: boolean };
export type CaptureProps = { mode: "in" | "out" | "expense"; onChange: (e: Capture) => void; value?: Capture };
export type BoardProps = {
  actor: Actor;
  activitiesHref?: string;
  today: string;
  config: Config;
  routes: Trip[];
  staff?: { id: string; name: string }[];
  tracking?: { day?: string; person?: string; section?: string; area?: string };
  daily?: DailyQuery;
  onDaily?: (next: DailyQuery) => void;
  profile?: (
    customer: string,
  ) =>
    | { address: string; phone: string; count: number; sales: number; debt: number; late: number; last?: string }
    | undefined;
  onTrack?: (params: Record<string, string>) => void;
  refresh?: () => Promise<void>;
  clients: Customer[];
  links: Link[];
  CapturePanel: React.ComponentType<CaptureProps>;
  send: (command: Command) => Promise<Trip>;
  reveal: (route: string, key: string, reason: string, positionOnly?: boolean) => Promise<Capture>;
  create?: (kind: Link["kind"] | "again", s: Stop) => string | undefined;
  clientHref?: (id: string, visit?: string) => string;
  recordHref?: (record: Link, visit: string) => string;
  focusStop?: string;
  demo?: boolean;
  initial?: string;
  legacy?: string;
  preselect?: string;
  defaultPage?: string;
  onNavigate?: (id: string, page: string) => void;
};
export type Save = (op: Op, r?: Trip) => Promise<void>;
