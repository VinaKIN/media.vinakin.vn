// Reads and writes spreadsheets without a library. Every cell is text: codes
// and phone numbers keep their leading zeros and no formula is ever run.
export type Sheet = { name: string; rows: string[][] };
export const maxFile = 10 * 1024 * 1024;
const maxUnpacked = 60 * 1024 * 1024;

function fail(message: string): never {
  throw Error(message);
}
export function parseText(text: string, sourceRows?: number[]): string[][] {
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = (
    sourceRows ? source.replace(/^(?:[ \t]*\n)+/, "") : source
  ).split("\n", 1)[0];
  const mark = ["\t", ";", ","].reduce((best, c) =>
    first.split(c).length > first.split(best).length ? c : best,
  );
  const rows: string[][] = [];
  let line = 1,
    start = 1,
    row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "\n") line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === mark || c === "\n") {
      row.push(cell.trim());
      cell = "";
      if (c === "\n") {
        if (row.some(Boolean)) {
          rows.push(row);
          sourceRows?.push(start);
        }
        start = line;
        row = [];
      }
    } else cell += c;
  }
  if (quoted) fail("Tệp có dấu ngoặc kép chưa đóng.");
  row.push(cell.trim());
  if (row.some(Boolean)) {
    rows.push(row);
    sourceRows?.push(start);
  }
  return rows;
}

const names: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};
const plain = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, k: string) =>
    k[0] !== "#"
      ? (names[k] ?? all)
      : String.fromCodePoint(
          k[1].toLowerCase() === "x"
            ? parseInt(k.slice(2), 16)
            : Number(k.slice(1)),
        ),
  );
const attr = (tag: string, name: string) =>
  plain(new RegExp("(?:^|\\s)" + name + '="([^"]*)"').exec(tag)?.[1] ?? "");
// Text of a shared or inline string, without phonetic hints.
const textOf = (xml: string) =>
  [
    ...xml
      .replace(/<rPh[\s\S]*?<\/rPh>/g, "")
      .matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g),
  ]
    .map((m) => plain(m[1]))
    .join("");

export async function unzip(data: ArrayBuffer) {
  const view = new DataView(data),
    decoder = new TextDecoder();
  let end = data.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) fail("Tệp không phải .xlsx hoặc đã hỏng.");
  const files = new Map<string, { at: number; size: number; way: number }>();
  let at = view.getUint32(end + 16, true),
    unpacked = 0;
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) fail("Tệp .xlsx đã hỏng.");
    const name = view.getUint16(at + 28, true);
    unpacked += view.getUint32(at + 24, true);
    if (unpacked > maxUnpacked) fail("Tệp quá lớn sau khi giải nén.");
    files.set(decoder.decode(new Uint8Array(data, at + 46, name)), {
      at: view.getUint32(at + 42, true),
      size: view.getUint32(at + 20, true),
      way: view.getUint16(at + 10, true),
    });
    at +=
      46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  let used = 0;
  return async (name: string) => {
    const f = files.get(name);
    if (!f) return "";
    const start =
        f.at +
        30 +
        view.getUint16(f.at + 26, true) +
        view.getUint16(f.at + 28, true),
      bytes = new Uint8Array(data, start, f.size);
    if (f.way === 0) return decoder.decode(bytes);
    if (f.way !== 8) fail("Tệp .xlsx dùng kiểu nén không hỗ trợ.");
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"))
      .getReader();
    const parts: Uint8Array[] = [];
    // The sizes written in the file can lie, so count what really comes out.
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      used += value.length;
      if (used > maxUnpacked) {
        await reader.cancel();
        fail("Tệp quá lớn sau khi giải nén.");
      }
      parts.push(value);
    }
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let put = 0;
    for (const p of parts) {
      all.set(p, put);
      put += p.length;
    }
    return decoder.decode(all);
  };
}
function isDate(id: number, code: string) {
  if ((id >= 14 && id <= 17) || id === 22) return true;
  return /[dmy]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
}
export function dayFromSerial(n: number, from1904: boolean) {
  // Excel believes 1900 was a leap year.
  const days = from1904 ? n + 1462 : n < 60 ? n + 1 : n;
  return new Date(Math.round((days - 25569) * 864e5))
    .toISOString()
    .slice(0, 10);
}
const columnOf = (ref: string) =>
  [...(/^[A-Z]+/.exec(ref)?.[0] ?? "A")].reduce(
    (n, c) => n * 26 + c.charCodeAt(0) - 64,
    0,
  ) - 1;
export async function readXlsx(
  data: ArrayBuffer,
  valuesOnly = false,
  firstSheetRows?: number[],
  sheetLines?: number[][],
): Promise<Sheet[]> {
  // Excel writers may use a namespace prefix on every element, including
  // formula tags. Normalize markup before checking or reading any values.
  const readPart = await unzip(data);
  const file = async (path: string) =>
    (await readPart(path)).replace(/(<\/?)[\w.-]+:/g, "$1");
  const book = await file("xl/workbook.xml");
  if (!book) fail("Tệp không phải .xlsx hoặc đã hỏng.");
  const links = new Map(
    [
      ...(await file("xl/_rels/workbook.xml.rels")).matchAll(
        /<Relationship\s([^>]*)>/g,
      ),
    ].map((m) => [attr(m[1], "Id"), attr(m[1], "Target")]),
  );
  const shared = [
    ...(await file("xl/sharedStrings.xml")).matchAll(
      /<si\s*\/>|<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g,
    ),
  ].map((m) => textOf(m[1] ?? ""));
  const styles = await file("xl/styles.xml");
  const codes = new Map(
    [...styles.matchAll(/<numFmt\s([^>]*)>/g)].map((m) => [
      Number(attr(m[1], "numFmtId")),
      attr(m[1], "formatCode"),
    ]),
  );
  const dated = [
    ...(/<cellXfs[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] ?? "").matchAll(
      /<xf\b([^>]*)>/g,
    ),
  ].map((m) => {
    const id = Number(attr(m[1], "numFmtId"));
    return isDate(id, codes.get(id) ?? "");
  });
  const old = /<workbookPr[^>]*date1904="(1|true)"/.test(book);
  const sheets: Sheet[] = [];
  for (const m of book.matchAll(/<sheet\s([^>]*)>/g)) {
    const target =
      links.get(attr(m[1].replace(/\s[\w.-]+:id="/g, ' r:id="'), "r:id")) ?? "";
    const xml = await file(
      target.startsWith("/") ? target.slice(1) : "xl/" + target,
    );
    const rows: string[][] = [];
    const lineNumbers: number[] = [];
    let physicalRow = 0;
    for (const line of xml.matchAll(
      /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g,
    )) {
      const number = Number(attr(line[1], "r"));
      physicalRow =
        Number.isSafeInteger(number) && number > physicalRow
          ? number
          : physicalRow + 1;
      if (!line[2]) continue;
      const row: string[] = [];
      for (const c of line[2].matchAll(
        /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g,
      )) {
        const head = c[1] ?? "",
          body = c[2] ?? "",
          ref = attr(head, "r"),
          type = attr(head, "t"),
          raw = plain(/<v[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "");
        if (valuesOnly && (type === "e" || /<f(?:\s|\/|>)/.test(body))) {
          fail(
            "Ô " +
              (/^[A-Z]{1,3}\d{1,7}$/.test(ref) ? ref : "Excel") +
              " chứa lỗi hoặc công thức. Hãy dán giá trị rồi nhập lại.",
          );
        }
        // A typed calendar date may carry a midnight time. Preserve other
        // timestamps for fields where the time is significant.
        const value =
          type === "d" && /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.0+)?Z?$/.test(raw)
            ? raw.slice(0, 10)
            : type === "s"
              ? (shared[Number(raw)] ?? "")
              : type === "inlineStr"
                ? textOf(body)
                : type === "e"
                  ? ""
                  : (type && type !== "n") ||
                      !raw ||
                      !Number.isFinite(Number(raw))
                    ? raw
                    : dated[Number(attr(head, "s"))]
                      ? dayFromSerial(Number(raw), old)
                      : String(Number(raw));
        const at = ref ? columnOf(ref) : row.length;
        if (at < 200) row[at] = value.trim();
      }
      if (row.some(Boolean)) {
        rows.push(Array.from(row, (v) => v ?? ""));
        if (!sheets.length) firstSheetRows?.push(physicalRow);
        if (sheetLines) lineNumbers.push(physicalRow);
      }
    }
    sheetLines?.push(lineNumbers);
    sheets.push({
      name: attr(m[1], "name"),
      rows,
    });
  }
  return sheets;
}

const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b: Uint8Array) =>
  (b.reduce((c, x) => table[(c ^ x) & 255] ^ (c >>> 8), 0xffffffff) ^
    0xffffffff) >>>
  0;
const safe = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
function letter(i: number): string {
  return (
    (i > 25 ? letter(Math.floor(i / 26) - 1) : "") +
    String.fromCharCode(65 + (i % 26))
  );
}
export type SheetDesign = {
  styles: string;
  worksheet: (
    sheet: Sheet,
    index: number,
    escape: (value: string) => string,
    column: (index: number) => string,
  ) => string;
};
export function writeXlsx(
  sheets: Sheet[],
  design?: SheetDesign,
): Uint8Array<ArrayBuffer> {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    pack = "http://schemas.openxmlformats.org/package/2006";
  const files: [string, string][] = [
    [
      "[Content_Types].xml",
      `${head}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    ],
    [
      "_rels/.rels",
      `${head}<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${safe(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${head}<Relationships xmlns="${pack}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    ],
    // Style 1 is text, so Excel does not turn 00123 into 123 when retyped.
    [
      "xl/styles.xml",
      design?.styles ??
        `${head}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`,
    ],
    ...sheets.map((s, i): [string, string] => [
      `xl/worksheets/sheet${i + 1}.xml`,
      design?.worksheet(s, i, safe, letter) ??
        `${head}<worksheet xmlns="${main}"><cols><col min="1" max="${Math.max(1, ...s.rows.map((r) => r.length))}" width="22" style="1" customWidth="1"/></cols><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => (v ? `<c r="${letter(x)}${y + 1}" s="${y ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${safe(v)}</t></is></c>` : "")).join("")}</row>`).join("")}</sheetData></worksheet>`,
    ]),
  ];
  const encoder = new TextEncoder(),
    body: Uint8Array[] = [],
    index: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const n = encoder.encode(name),
      data = encoder.encode(content);
    const entry = new Uint8Array(46 + n.length),
      e = new DataView(entry.buffer);
    e.setUint32(0, 0x02014b50, true);
    e.setUint16(4, 20, true);
    e.setUint16(6, 20, true);
    e.setUint16(8, 0x800, true);
    e.setUint16(14, 0x21, true);
    e.setUint32(16, crc(data), true);
    e.setUint32(20, data.length, true);
    e.setUint32(24, data.length, true);
    e.setUint16(28, n.length, true);
    e.setUint32(42, offset, true);
    entry.set(n, 46);
    // The local header repeats bytes 6 to 32 of the index entry.
    const local = new Uint8Array(30 + n.length);
    new DataView(local.buffer).setUint32(0, 0x04034b50, true);
    local.set(entry.subarray(6, 32), 4);
    local.set(n, 30);
    index.push(entry);
    body.push(local, data);
    offset += local.length + data.length;
  }
  const size = index.reduce((s, x) => s + x.length, 0),
    end = new Uint8Array(22),
    d = new DataView(end.buffer);
  d.setUint32(0, 0x06054b50, true);
  d.setUint16(8, files.length, true);
  d.setUint16(10, files.length, true);
  d.setUint32(12, size, true);
  d.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const part of [...body, ...index, end]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
// Optionally collect original positions for import feedback. The rows exposed
// to existing consumers still omit blank lines, including in later sheets.
export async function readSheets(
  name: string,
  data: ArrayBuffer,
  valuesOnly = false,
  firstSheetRows?: number[],
  sheetLines?: number[][],
) {
  if (data.byteLength > maxFile) fail("Tệp vượt 10 MB. Hãy chia nhỏ.");
  if (/\.xls$/i.test(name))
    fail("Tệp .xls đời cũ. Mở bằng Excel rồi lưu lại thành .xlsx.");
  if (/\.xlsx$/i.test(name))
    return readXlsx(data, valuesOnly, firstSheetRows, sheetLines);
  if (!/\.(csv|txt|tsv)$/i.test(name)) fail("Chỉ nhận tệp .xlsx hoặc .csv.");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return fail("Tệp CSV cần lưu ở dạng UTF-8 để không lỗi dấu tiếng Việt.");
  }
  const lines = firstSheetRows ?? [];
  const rows = parseText(text, lines);
  sheetLines?.push(lines);
  return [{ name, rows }];
}
