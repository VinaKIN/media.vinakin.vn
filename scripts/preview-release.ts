import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const meta = /<meta name="vk-release" content="([a-f0-9]{12})\|(\d{4}-\d\d-\d\d)">/;
const read = (file: string) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
export function previousRelease(file: string) {
  return existsSync(file) ? read(file).match(meta)?.[0] : undefined;
}

// Use the generated application content. Git's HEAD may be the previous
// publication or an internal branch and should never identify a public build.
export function releaseTag(pages: [string, string][], previous?: string, now = new Date()) {
  const hash = createHash("sha256");
  for (const [file, contents] of pages) {
    hash.update(file).update("\0").update(contents.replace(meta, "").replaceAll("\r\n", "\n")).update("\0");
  }
  const id = hash.digest("hex").slice(0, 12);
  const old = previous?.match(meta);
  if (old && old[1] === id) return old[0];
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
  return '<meta name="vk-release" content="' + id + "|" + date + '">';
}

export function markPreview(dir: string, previous: string | undefined, v5: boolean) {
  const files = ["home.html", "business.html", "chat.html", "settings.html", "people.html", "hr.html",
    "payroll.html", "workflow.html", "vinakin-id.html", "index.html", "hr-sw.js", "hr.webmanifest",
    ...(v5 ? ["permissions.html", "v5.js"] : ["marketing-v10.html", "marketing.html", "mail.html", "goal.html"])];
  const pages: [string, string][] = files.map(file => [file, read(join(dir, file))]);
  const tag = releaseTag(pages, previous);
  for (const [name, page] of pages) {
    if (name !== "settings.html" && name !== "permissions.html") continue;
    // The V5 permissions template uses an implicit head.
    const anchor = /<meta\s+charset=[^>]+>/i;
    if (!anchor.test(page)) throw Error("Thiếu mã ký tự của " + name);
    const output = page.replace(meta, "").replace(anchor, charset => charset + tag);
    writeFileSync(join(dir, name), output);
  }
}
