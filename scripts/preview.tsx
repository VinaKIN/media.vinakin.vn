import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync, writeFileSync as writeNormal } from "node:fs";
import { writeV5 } from "./preview-v5";
import { markPreview, previousRelease } from "./preview-release";
import { buildSync } from "esbuild";
import { themeBoot } from "../components/crm/theme";
import { createHash } from "node:crypto";
import { LauncherButton, LauncherMenu } from "../components/crm/Launcher";
import { buildMarketing } from "./marketing-review/build";
import { exportMarketing } from "./marketing-v10/export";
import { buildMail } from "./mail/build";
const previewV5 = process.env.VK_PREVIEW_V5 === "1";
const simulatorDir = previewV5 ? "../../output/VinaKIN-V5" : "v5";
const previousCRM = previousRelease("settings.html");
const previousV5 = previousRelease(simulatorDir + "/permissions.html");
if (!previewV5) writeNormal("marketing.html", buildMarketing());
if (!previewV5) exportMarketing();
if (!previewV5) writeNormal("mail.html", buildMail());
function writeFileSync(file: string, html: string) {
  if (!previewV5) writeNormal(file, html);
  writeV5(file, html);
}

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
// Marketing has no React root. Bind the same interactions inside its picker marker.
const launcher = buildSync({
  entryPoints: ["scripts/marketing-launcher.ts"],
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  write: false,
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
}).outputFiles[0].text;
const updated = inject(
  inject(
    original,
    "crm-picker",
    renderToStaticMarkup(<LauncherMenu marketing portable />) +
      '<link rel="stylesheet" href="assets/crm/journey.css">' +
      '<style>' + (readFileSync("app/access.css", "utf8") + readFileSync("app/hub.css","utf8") + readFileSync("app/device.css","utf8")).replaceAll('url("/', 'url("').replaceAll("\r\n","\n") + '</style>' +
      "<style>" + readFileSync("app/marketing-mascot.css", "utf8").replaceAll("\r\n", "\n") +
      "\n" + readFileSync("app/calm.css", "utf8").replaceAll("\r\n", "\n") + "</style>" +
      "<script>" + launcher.replace(/<\/script/gi, "<\\/script") + "</script>",
    1,
  ),
  "crm-launcher",
  renderToStaticMarkup(<LauncherButton />),
  2,
);
function standalone(entry: string, title: string, styles: string[]) {
  const js = buildSync({
    entryPoints: [entry],
    inject: entry === "scripts/access-preview.tsx" ? ["scripts/keyboard.ts"] : ["scripts/keyboard.ts", "scripts/file-assist.ts"],
    write: false,
    bundle: true,
    minify: true,
    format: "iife",
    platform: "browser",
    jsx: "automatic",
    legalComments: "inline",
    define: { "process.env.NODE_ENV": '"production"' },
  }).outputFiles[0].text;
  const css = (entry === "scripts/access-preview.tsx" ? styles : [...styles, "app/calm.css", "app/hub.css", "app/device.css", "shared/ui/phone-nav.css", "shared/ui/local-tools.css"])
    .map((file) => readFileSync(file, "utf8"))
    .join("\n")
    .replace('@import "../assets/crm/navigation.css";', "")
    .replaceAll('url("/', 'url("')
    .replaceAll('url(/goals/files/', 'url(public/goals/files/')
    .replaceAll('url(/assets/logo/', 'url(assets/logo/')
    .replaceAll("\r\n", "\n");
  return `<!doctype html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,interactive-widget=resizes-content"><title>${title}</title><script>${themeBoot}</script><link rel="icon" type="image/svg+xml" href="assets/logo/vinakin-logo.svg"><link rel="stylesheet" href="assets/crm/navigation.css"><style>${css}</style></head><body><div id="root"></div><script>${js.replace(/<\/script/gi, "<\\/script")}</script></body></html>\n`;
}
const foundation = [
  "app/style.css",
  "app/group.css",
  "app/sales.css",
];
const appearance = ["app/light.css", "app/phone.css"];
const html = standalone("scripts/portable.tsx", "VinaKIN · CRM Kinh doanh", [
  ...foundation,
  "app/workspace.css",
  "app/quick-bar.css",
  ...appearance,
  "app/relations.css",
  "app/visits.css",
  "app/tracking.css",
  "app/today.css",
  "app/excel.css",
  "app/mascot.css",
  "assets/crm/journey.css",
  "app/crm-focus.css",
  "app/atelier.css",
]);
const chat = standalone("scripts/chat.tsx", "VINAKIN CHAT", [
  "app/chat.css",
  "app/chat-workspace.css",
  "app/chat-hub.css",
  "app/chat-rooms.css",
  "app/suite-guides.css",
]);
if (previewV5 || original !== updated) writeFileSync("index.html", updated);
else writeV5("index.html", updated);
writeFileSync("home.html",standalone("scripts/home.tsx","Bàn Làm Việc · VinaKIN",[]));
writeFileSync("business.html", html);
writeFileSync("chat.html", chat);
writeFileSync("vinakin-id.html", standalone("scripts/access-preview.tsx", "VinaKIN ID · Đăng nhập", ["app/access.css"]));
writeFileSync("settings.html", standalone("scripts/settings.tsx", "Thiết lập · VinaKIN", [
  ...foundation, ...appearance, "app/settings/center.css", "app/settings/overview.css", "app/settings/operations.css",
]));
const hr = standalone("scripts/hr.tsx", "Nhân sự · VinaKIN", [
  ...foundation, ...appearance, "app/hr/hr.css", "app/mascot.css",
]).replace(
  "</head>",
  '<meta name="theme-color" content="#0B2545"><link rel="manifest" href="hr.webmanifest"><link rel="apple-touch-icon" href="assets/logo/hr-192.png"></head>',
);
writeFileSync("hr.html", hr);
for (const [page, title] of Object.entries({
  people: "Thông tin nhân sự",
  workflow: "Workflow",
  payroll: "Bảng lương",
})) {
  // Keep the V5 permission simulator on its existing role-scoped entry.
  if (page === "payroll") {
    const styles = [...foundation, "app/workspace.css", ...appearance, "app/teamspace.css", "app/payroll/components.css", ...(!previewV5 ? ["app/payroll/run.css", "app/payroll/shell.css", "app/payroll/studio.css"] : []), "app/mascot.css", "app/suite-guides.css"];
    if (!previewV5) writeNormal("payroll.html", standalone("scripts/payroll.tsx", title + " · VinaKIN", styles));
    writeV5("payroll.html", standalone("scripts/teamspace.tsx", title + " · VinaKIN", styles));
    continue;
  }
  const teamStyles = [
      ...foundation, "app/workspace.css", ...appearance, "app/teamspace.css",
      "app/mascot.css", "app/suite-guides.css",
      ...(page === "workflow" ? ["app/workflow/flow.css", "app/workflow/desk.css", "app/workflow/kanban.css"] : []),
  ];
  if (page === "workflow") {
    if (!previewV5) writeNormal("workflow.html", standalone("scripts/workflow.tsx", title + " · VinaKIN", [...teamStyles,"app/workflow/automation.css", "app/goals/goals.css", "app/goals/forms.css", "app/goals/workspace.css", "app/goals/diagram.css", "app/goals/map.css", "app/goals/studio.css","app/goal/review.css","app/workflow/process.css"]));
    if (!previewV5) writeNormal("goal.html", standalone("scripts/goal.tsx","Goal · Mục tiêu & KPI · VinaKIN",[...foundation, ...appearance,"app/goal/review.css"]));
    writeV5("workflow.html", standalone("scripts/teamspace.tsx", title + " · VinaKIN", teamStyles));
  } else {
    if (!previewV5) writeNormal(page + ".html", standalone("scripts/people.tsx", title + " · VinaKIN", [...teamStyles,"app/people/people.css"]));
    writeV5(page + ".html", standalone("scripts/teamspace.tsx", title + " · VinaKIN", teamStyles));
  }
}
const version = createHash("sha256").update(hr).update(readFileSync("assets/crm/navigation.css")).digest("hex").slice(0,16);
writeFileSync("hr-sw.js", readFileSync("scripts/hr-service-worker.js","utf8").replace("__VERSION__",version).replaceAll("\r\n","\n"));
if (!previewV5) markPreview(".", previousCRM, false);
markPreview(simulatorDir, previousV5, true);
