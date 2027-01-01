import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { buildSync } from "esbuild";
import { sample } from "../modules/hr/logic/sample";
import { launcherCss } from "./launcher-style";

// Keep the permission simulator scoped to /v5/. Normal entry points never load its
// account switcher or simulated grants. Both suites use the same static assets.
const local = process.env.VK_PREVIEW_V5 === "1";
const out = resolve(local ? "../../output/VinaKIN-V5" : "v5");
const read = (path: string) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const assets = (html: string) => local ? html : html.replace(/(?<![\w./-])(assets|fonts|styles)\//g, "../$1/");
function page(file: string, html: string) {
  if (!/<head[ >]/i.test(html)) throw Error("Missing head in " + file);
  const protectedPage = html
    // Menu Marketing tạo sẵn lúc xuất trang, trước khi trình duyệt biết về V5.
    .replace(/<a\b[^>]*\bdata-app="goal"[^>]*>[\s\S]*?<\/a>/g, "")
    .replace(/<section class="vk-suite-links"[^>]*>[\s\S]*?<\/section>/g,"")
    .replaceAll('href="marketing-v10.html"', 'href="index.html"')
    .replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/echarts/', '<script async src="https://cdnjs.cloudflare.com/ajax/libs/echarts/')
    .replace(/<script>([\s\S]*?)<\/script>/gi, (_, code) =>
      "<script>if (window.vkV5?.mount) {\n" + code + "\n}</script>")
    .replace(/<head[^>]*>/i, (tag) => tag + '<meta charset="utf-8"><link rel="icon" href="assets/logo/vinakin-logo.svg"><script src="v5.js"></script>');
  writeFileSync(join(out, file), assets(protectedPage).replace(/^[ \t]+$/gm, ""));
}
export function writeV5(file: string, html: string) {
  mkdirSync(out, { recursive: true });
  if (file !== "hr-sw.js") return page(file, html);
  // Do not cache a different user's simulation.
  writeFileSync(join(out, file), "self.addEventListener('activate',e=>e.waitUntil(self.registration.unregister()));");
  if (local) for (const dir of ["assets", "fonts", "styles"]) cpSync(dir, join(out, dir), { recursive: true });
  writeFileSync(join(out, "hr.webmanifest"), assets(read("hr.webmanifest")));
  writeFileSync(join(out, "v5.js"), read("scripts/v5.js"));
  const rules = buildSync({
    entryPoints: ["modules/settings/logic/preview-catalog.ts"],
    bundle: true, format: "iife", globalName: "CatalogRules", write: false, platform: "browser",
  }).outputFiles[0].text;
  const source = read("modules/settings/preview/permissions.template.html");
  if (!source.includes("/* INSERT_CATALOG_RULES */")) throw Error("Thiếu vị trí ghép quy tắc Thiết lập");
  const view = buildSync({
    entryPoints: ["modules/settings/preview/SystemShell.tsx"], bundle: true, jsx: "automatic",
    platform: "browser", format: "iife", globalName: "SystemView", write: false, minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
  }).outputFiles[0].text;
  const settings = source
    // The permissions template consumes these handlers in one classic script.
    .replace("/* OPERATIONS */", () => read("modules/settings/preview/operations.js").replace(/^export (?=function op)/gm, ""))
    .replace("/* PROOF_SAMPLE */[]", () => JSON.stringify(
      sample("2026-12-18").punches.filter(p => p.day === "2026-12-18").map(
        ({id,employee,day,time,kind,site,photo,distance,accuracy,issues}) =>
          ({id,employee,day,time,kind,site,photo,distance,accuracy,issues})
      )
    ))
    .replace("/* INSERT_CATALOG_RULES */", () => rules.replace(/<\/script/gi, "<\\/script"))
    .replace("/* SYSTEM_VIEW */", () => view.replace(/<\/script/gi, "<\\/script"))
    .replace("/* SYSTEM_CSS */", () => [read("modules/settings/preview/system.css"), read("modules/settings/preview/system-motion.css"), launcherCss()].join("\n"));
  writeFileSync(join(out, "permissions.html"), assets(settings));
}
