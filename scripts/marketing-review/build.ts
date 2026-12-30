import { readFileSync } from "node:fs";
import { buildSync } from "esbuild";
import { launcherCss } from "../launcher-style";

function data(path: string, type: string) {
  return JSON.stringify(
    "data:image/" + type + ";base64," + readFileSync(path).toString("base64"),
  );
}

// The public preview is self-contained. No localhost services or production credentials.
export function buildMarketing() {
  const { outputFiles } = buildSync({
    entryPoints: ["scripts/marketing-review/ui/app.tsx"],
    write: false,
    charset: "utf8",
    target: "es2022",
    minify: true,
    bundle: true,
    outfile: "review.js",
    jsx: "automatic",
    legalComments: "none",
    define: {
      "process.env.NODE_ENV": '"production"',
      LOGO: data("assets/logo/vinakin-logo.svg", "svg+xml"),
      MASCOT: data("assets/mascot2/mkt/vk-mkt-01-s.webp", "webp"),
    },
  });
  const js = outputFiles.find((f) => f.path.endsWith(".js"))?.text;
  const css = outputFiles.find((f) => f.path.endsWith(".css"))?.text;
  if (!js || !css) throw Error("Thiếu nội dung CRM Marketing");
  return [
    '<!doctype html><html lang="vi"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="robots" content="noindex"><meta name="vinakin-source" content="28e8af2">',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'\">",
    '<title>CRM Marketing V10B · VinaKIN</title><link rel="icon" href="data:,">',
    "<style>" + css.replaceAll(/<\/style/gi, "<\\/style") + launcherCss() + "</style></head>",
    '<body><div id="app"></div><noscript>Bật JavaScript để xem CRM Marketing.</noscript>',
    "<script>" +
      js.replaceAll(/<\/script/gi, "<\\/script") +
      "</script></body></html>",
    "",
  ].join("\n");
}
