import { z } from "zod";
import {
  applyRoom,
  askToJoin,
  guestOps,
  guestView,
  inviteRoom,
  roomCommand,
  type GuestView,
  type Rooms,
} from "./chat-rooms";

// What the page behind the QR may ask for. The page never names a room: the
// code decides it, here and nowhere else.
const token = z.string().regex(/^[\w-]{24,64}$/);
export const guestAsk = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("look"), token }),
  z.strictObject({
    op: z.literal("join"),
    token,
    name: z.string().trim().min(1).max(60),
  }),
  z.strictObject({
    op: z.literal("do"),
    token,
    command: z.looseObject({ op: z.enum(guestOps) }),
  }),
]);
export type GuestAsk = z.input<typeof guestAsk>;
export type GuestAnswer = { view: GuestView; error?: string };

// `change` is only called when something has to be saved, and gets a function
// that works on the newest copy.
export function serveGuest(
  read: () => Rooms | null,
  change: (step: (now: Rooms) => Rooms) => string,
  ask: z.infer<typeof guestAsk>,
  guest: string,
  now: string,
): GuestAnswer {
  let error = "";
  if (ask.op === "join")
    error = change((s) => askToJoin(s, ask.token, guest, ask.name, now));
  if (ask.op === "do")
    error = change((s) => {
      const found = inviteRoom(s, ask.token);
      if (!found) throw Error("Mã mời không đúng.");
      const command = roomCommand.parse({
        ...ask.command,
        room: found.r.id,
      });
      return applyRoom(s, guest, command, now);
    });
  const state = read();
  return {
    view: state ? guestView(state, ask.token, guest, now) : { status: "over" },
    ...(error ? { error } : {}),
  };
}
// Sentences written for the screen pass through; anything else is not shown.
export const readable = (e: unknown) =>
  e instanceof Error && e.name !== "ZodError" && e.constructor === Error
    ? e.message
    : "Kiểm tra lại nội dung vừa nhập.";
