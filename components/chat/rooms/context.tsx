import { createContext, useContext } from "react";
import type { Measure, PartIn } from "../../../lib/group/chat-parts";
import type { Person } from "../../../lib/group/chat-people";
import type { Prefs } from "../../../lib/group/chat-prefs";
import type {
  Room,
  RoomCommand,
  Rooms,
  Side,
} from "../../../lib/group/chat-rooms";
import type { Item } from "../../../lib/group/chat-view";
import type { View } from "../../../lib/group/model";

export type Dialog =
  | { kind: "new"; link?: Room["link"]; name?: string }
  | { kind: "direct" }
  | { kind: "add" }
  | { kind: "invite" }
  | { kind: "call"; video: boolean }
  | { kind: "search" }
  | { kind: "pins" }
  | { kind: "keys" }
  | { kind: "look" }
  | { kind: "poll" }
  | { kind: "card" }
  | { kind: "contact" }
  | { kind: "place" }
  | { kind: "measure"; from?: Measure }
  | { kind: "task"; text?: string }
  | { kind: "ask"; text?: string }
  | { kind: "todo"; text?: string }
  | { kind: "remind"; text?: string }
  | { kind: "note"; list: "notes" | "decisions"; text?: string }
  | { kind: "replies" }
  | { kind: "digest"; items: Item[] }
  | { kind: "message"; item: Item }
  | { kind: "forward"; item: Item }
  | { kind: "arrange"; room: string };
export type Entry = {
  room: Room;
  items: Item[];
  title: string;
  unread: number;
  calls: number;
  quiet: boolean;
};
// What a screen sends; the desk decides which store it belongs to.
export type Draft = {
  // Chosen by the sender when it has to be found again, to take it back.
  id?: string;
  text: string;
  internal: boolean;
  reply?: string;
  asset?: string;
  card?: Extract<RoomCommand, { op: "say" }>["card"];
  poll?: Extract<RoomCommand, { op: "say" }>["poll"];
  part?: PartIn;
};
export type Desk = {
  v: View;
  me: Person;
  state: Rooms;
  now: string;
  portable: boolean;
  entries: Entry[];
  prefs: Prefs;
  savePrefs: (change: (now: Prefs) => Prefs) => boolean;
  run: (c: RoomCommand) => boolean;
  error: string;
  warn: (text: string) => void;
  open: (room: string, message?: string) => void;
  direct: (person: string) => void;
  dialog: Dialog | null;
  show: (d: Dialog | null) => void;
  say: (room: string, d: Draft) => Promise<boolean>;
  forward: (item: Item, from: string, to: string[]) => Promise<string>;
};
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => useContext(DeskContext);

export type Current = Desk & {
  entry: Entry;
  room: Room;
  items: Item[];
  title: string;
  lead: boolean;
  helper: boolean;
  outside: string[];
  reply?: Item;
  respond: (i?: Item) => void;
  // Which side is on screen; it alone decides who gets what is written.
  side: Side;
  turn: (s: Side) => void;
  // Staff in a room with outsiders see two sides, everyone else sees one.
  split: boolean;
  // What the side on screen holds; `items` is the whole room.
  shown: Item[];
  // Messages waiting on each side.
  waits: Record<Side, number>;
  jump: (id: string) => void;
  // What was unread when the room was opened.
  fresh: Item[];
};
export const CurrentContext = createContext<Current | null>(null);
export const useCurrent = () => useContext(CurrentContext);
