import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync, writeFileSync } from "node:fs";
import { buildSync } from "esbuild";
import { LauncherButton, LauncherMenu } from "../components/crm/Launcher";

// Both entry points use the same controls. Only replace delimited fragments in Marketing.
const original = readFileSync("index.html", "utf8");
function inject(html: string, id: string, content: string, count: number) {
  const pattern = new RegExp(
    "<!-- " + id + " -->[\\s\\S]*?<!-- /" + id + " -->",
    "g",
  );
  if (html.match(pattern)?.length !== count)
    throw Error("Missing or ambiguous " + id + " markers");
  return html.replace(
    pattern,
    () => "<!-- " + id + " -->" + content + "<!-- /" + id + " -->",
  );
}
const updated = inject(
  inject(
    original,
    "crm-picker",
    renderToStaticMarkup(<LauncherMenu marketing portable />),
    1,
  ),
  "crm-launcher",
  renderToStaticMarkup(<LauncherButton />),
  2,
);
function standalone(entry: string, title: string, styles: string[]) {
  const js = buildSync({
    entryPoints: [entry],
    write: false,
    bundle: true,
    minify: true,
    format: "iife",
    platform: "browser",
    jsx: "automatic",
    legalComments: "inline",
    define: { "process.env.NODE_ENV": '"production"' },
  }).outputFiles[0].text;
  const css = styles
    .map((file) => readFileSync(file, "utf8"))
    .join("\n")
    .replace('@import "../assets/crm/navigation.css";', "")
    .replaceAll('url("/', 'url("')
    .replaceAll("\r\n", "\n");
  return `<!doctype html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" type="image/svg+xml" href="assets/logo/vinakin-logo.svg"><link rel="stylesheet" href="assets/crm/navigation.css"><style>${css}</style></head><body><div id="root"></div><script>${js.replace(/<\/script/gi, "<\\/script")}</script></body></html>\n`;
}
const html = standalone("scripts/portable.tsx", "VinaKIN · CRM Kinh doanh", [
  "app/style.css",
  "app/group.css",
  "app/sales.css",
  "app/workspace.css",
  "app/quick-bar.css",
  "app/light.css",
  "app/phone.css",
  "app/relations.css",
  "app/visits.css",
  "app/tracking.css",
  "app/today.css",
  "app/excel.css",
]);
const chat = standalone("scripts/chat.tsx", "VINAKIN CHAT", [
  "app/chat.css",
  "app/chat-workspace.css",
  "app/chat-hub.css",
  "app/chat-rooms.css",
]);
if (original !== updated) writeFileSync("index.html", updated);
writeFileSync("business.html", html);
writeFileSync("chat.html", chat);
