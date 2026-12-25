import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { maxFile } from "../../lib/group/chat-parts";
import { fileIds, readRooms } from "../../lib/group/chat-rooms";

// Photos and files sent in the chat, next to the trial data and outside git.
// Never opened or run here: only kept and handed back as plain bytes.
const good = /^[\w-]{8,64}$/;
export class TrialFiles {
  private used: number;
  constructor(
    private folder: string,
    private room = 1024 * 1024 * 1024,
  ) {
    mkdirSync(folder, { recursive: true });
    this.used = readdirSync(folder).reduce(
      (n, f) => n + statSync(join(folder, f)).size,
      0,
    );
  }
  put(id: string, bytes: Buffer) {
    if (!good.test(id) || !bytes.length || bytes.length > maxFile) return 400;
    const old = this.get(id);
    // Sent again after a lost answer. Another file never takes its place.
    if (old) return old.equals(bytes) ? 200 : 409;
    if (this.used + bytes.length > this.room) return 507;
    writeFileSync(join(this.folder, id), bytes, { flag: "wx" });
    this.used += bytes.length;
    return 200;
  }
  get(id: string) {
    const path = join(this.folder, id);
    return good.test(id) && existsSync(path) ? readFileSync(path) : undefined;
  }
  // Called after the rooms were saved: files of messages taken back go away.
  tidy(before: string | null, after: string | null) {
    const old = readRooms(before),
      now = readRooms(after);
    if (!old || !now) return;
    const kept = new Set(fileIds(now));
    for (const id of fileIds(old)) {
      const path = join(this.folder, id);
      if (kept.has(id) || !good.test(id) || !existsSync(path)) continue;
      this.used -= statSync(path).size;
      rmSync(path);
    }
  }
}
