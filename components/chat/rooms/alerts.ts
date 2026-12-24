import { useEffect, useRef } from "react";
import { hushed, type Device } from "../../../lib/group/chat-prefs";
import type { Entry } from "./context";

let audio: AudioContext | undefined;
// Two short notes made in the browser; there is no sound file to fetch.
export function ring() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const start = audio.currentTime + 0.02;
    [660, 880].forEach((tone, n) => {
      const note = audio!.createOscillator(),
        loud = audio!.createGain(),
        at = start + n * 0.13;
      note.frequency.value = tone;
      loud.gain.setValueAtTime(0.0001, at);
      loud.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
      loud.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
      note.connect(loud).connect(audio!.destination);
      note.start(at);
      note.stop(at + 0.26);
    });
  } catch {}
}
export const canBuzz = () =>
  typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
export const buzz = () => {
  try {
    navigator.vibrate?.(120);
  } catch {}
};
// Tells of messages that came after the page was opened, while it is open.
export function useAlerts(entries: Entry[], d: Device, viewing?: string) {
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!entries.length) return;
    const before = known.current,
      all = new Set<string>();
    let news = false;
    for (const e of entries)
      for (const i of e.items) {
        all.add(i.id);
        news ||=
          !!before &&
          !before.has(i.id) &&
          !i.mine &&
          !e.quiet &&
          (document.hidden || e.room.id !== viewing);
      }
    known.current = all;
    if (!news || hushed(d.hush, new Date().toISOString())) return;
    if (d.sound) ring();
    if (d.buzz) buzz();
  }, [entries, d, viewing]);
}
