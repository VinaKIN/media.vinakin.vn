import { scopePreviewKeys } from "./preview-keys";
import { buildSync } from "esbuild";
import { launcherCss } from "../launcher-style";
import { chatbotExamples } from "./chatbot-samples";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

// Xuất riêng bản chạy trong trình duyệt. Không nạp phiên thử, tệp khách hoặc cấu hình máy chủ.
export function exportMarketing(previewFile?:string) {
  const picture = (file: string, type: string) =>
    JSON.stringify(
      "data:image/" +
        type +
        ";base64," +
        readFileSync("assets/" + file).toString("base64"),
    );
  const build = buildSync({
    entryPoints: ["scripts/marketing-v10/ui/app.tsx"],
    outfile: "marketing-v10.js",
    write: false,
    loader: { ".svg": "dataurl", ".ttf": "dataurl", ".webp": "dataurl" },
    bundle: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    minify: true,
    charset: "utf8",
    target: "es2022",
    define: {
      MKT_PREVIEW_B:JSON.stringify(!!previewFile),
      "process.env.NODE_ENV": '"production"',
      CHATBOT_EXAMPLES: JSON.stringify(chatbotExamples()),
      LOGO: picture("logo/vinakin-logo.svg", "svg+xml"),
      MASCOT: picture("mascot2/mkt/vk-mkt-01-s.webp", "webp"),
    },
  });
  function asset(ext: string) {
    const data = build.outputFiles.find((f) => f.path.endsWith(ext))?.text;
    if (!data) throw Error("Thiếu gói Marketing " + ext);
    return data.replaceAll("\r\n", "\n");
  }
  const bundle = asset(".js");
  const js = (previewFile ? scopePreviewKeys(bundle) : bundle).replace(/<\/script/gi, "<\\/script");
  const css =
    asset(".css") + launcherCss() +
    ".mkt .vn-head .vn-logo{background-image:url(" +
    picture("logo/vinakin-logo.svg", "svg+xml") +
    ")}";
  const digest = createHash("sha256").update(js).digest("base64");
  const policy = (previewFile?"media-src blob: data:; manifest-src 'self'; worker-src 'self'; ":"")+
    "default-src 'none'; script-src 'sha256-" +
    digest +
    "'; style-src 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
  writeFileSync(
    previewFile??"marketing-v10.html",
    `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
${previewFile?'<link rel="manifest" href="marketing-pheu.webmanifest"><meta name="theme-color" content="#134e9f">':""}<title>CRM Marketing ${previewFile?"· Bản thử B":"V10"} · VinaKIN</title><link rel="icon" href="assets/logo/vinakin-logo.svg">
<style>${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>\n`,
  );
}
