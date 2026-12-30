import { buildSync } from "esbuild";
import { launcherCss } from "../launcher-style";
import { mailTitle } from "../../modules/mail/config";
export function buildMail() {
  const result = buildSync({
    entryPoints: ["scripts/mail/entry.tsx"],
    outfile: "mail.js",
    bundle: true,
    write: false,
    charset: "utf8",
    minify: true,
    jsx: "automatic",
    legalComments: "none",
    target: "es2022",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const css = result.outputFiles.find((f) => f.path.endsWith(".css"))!.text;
  const js = result.outputFiles.find((f) => f.path.endsWith(".js"))!.text;
  return (
    '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>' +
    mailTitle +
    "</title><style>body{margin:0}" +
    css + launcherCss() +
    '</style></head><body><div id="vk-mail"></div><script>' +
    js.replace(/<\/script/gi, "<\\/script") +
    "</script></body></html>\n"
  );
}
