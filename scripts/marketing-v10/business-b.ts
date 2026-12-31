import { scopePreviewKeys } from "./preview-keys";
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
// Bản thử dùng lại giao diện đã đóng gói. Chỉ entry này bật lối vào của Sale.
const original = readFileSync("business.html", "utf8");
const at = original.indexOf('<div id="root"></div><script>');
if (at < 0) throw Error("Thiếu khung CRM Kinh doanh");
async function exportBusinessB() {
  const result = await build({
    plugins: [
      {
        name: "sale-capture-b",
        setup(builder) {
          builder.onLoad(
            { filter: /[\\/]crm[\\/]after[\\/]Leads\.tsx$/ },
            ({ path }) => {
              const source = readFileSync(path, "utf8");
              const anchor = "before={<CustomerListTabs current={leadTab} />}";
              if (source.split(anchor).length !== 2)
                throw Error("Cần kiểm tra liên kết danh sách tiềm năng");
              return {
                contents:
                  'import { Handoff } from "../../../scripts/marketing-v10/ui/Handoff";\n' +
                  source
                    .replace(
                      'title="Danh sách tiềm năng"',
                      'title="Tiềm năng nhập tại Kinh doanh"',
                    )
                    .replace(
                      anchor,
                      'before={<><CustomerListTabs current={leadTab} /><Handoff role={m.role} query={p.q ?? ""}/></>}',
                    ),
                loader: "tsx",
              };
            },
          );
          builder.onLoad(
            { filter: /[\\/]crm[\\/]People\.tsx$/ },
            ({ path }) => {
              const source = readFileSync(path, "utf8");
              const anchor = '{c && <ImportButton kind="customer" />}';
              if (source.split(anchor).length !== 2)
                throw Error("Cần kiểm tra thanh thao tác Khách hàng");
              const link = `{c && (m.role === "sale" || m.role === "director") && (
              <a className="customer-button primary" href="marketing-pheu.html?entry=sale#capture">
                Ghi nhận khách
              </a>
            )}`;
              return {
                contents: source.replace(anchor, link + anchor),
                loader: "tsx",
              };
            },
          );
        },
      },
    ],
    entryPoints: ["scripts/portable.tsx"],
    inject: ["scripts/keyboard.ts", "scripts/file-assist.ts"],
    write: false,
    bundle: true,
    minify: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    define: { MKT_PREVIEW_B: "true", "process.env.NODE_ENV": '"production"' },
  });
  const js = scopePreviewKeys(result.outputFiles[0].text);
  writeFileSync(
    "business-pheu.html",
    original.slice(0, at) +
      '<div id="root"></div><script>' +
      js.replace(/<\/script/gi, "<\\/script") +
      "</script></body></html>\n",
  );
}
void exportBusinessB();
