"use strict";
var VKSheet = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // shared/data/logic/sheet.ts
  var sheet_exports = {};
  __export(sheet_exports, {
    dayFromSerial: () => dayFromSerial,
    maxFile: () => maxFile,
    parseText: () => parseText,
    readSheets: () => readSheets,
    readXlsx: () => readXlsx,
    writeXlsx: () => writeXlsx
  });
  var maxFile = 10 * 1024 * 1024;
  var maxUnpacked = 60 * 1024 * 1024;
  function fail(message) {
    throw Error(message);
  }
  function parseText(text) {
    const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const first = source.split("\n", 1)[0];
    const mark = ["	", ";", ","].reduce(
      (best, c) => first.split(c).length > first.split(best).length ? c : best
    );
    const rows = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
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
          rows.push(row);
          row = [];
        }
      } else cell += c;
    }
    if (quoted) fail("T\u1EC7p c\xF3 d\u1EA5u ngo\u1EB7c k\xE9p ch\u01B0a \u0111\xF3ng.");
    if (cell || row.length) rows.push([...row, cell.trim()]);
    return rows.filter((r) => r.some(Boolean));
  }
  var names = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'"
  };
  var plain = (s) => s.replace(
    /&(#x[\da-f]+|#\d+|\w+);/gi,
    (all, k) => k[0] !== "#" ? names[k] ?? all : String.fromCodePoint(
      k[1].toLowerCase() === "x" ? parseInt(k.slice(2), 16) : Number(k.slice(1))
    )
  );
  var attr = (tag, name) => plain(new RegExp("(?:^|\\s)" + name + '="([^"]*)"').exec(tag)?.[1] ?? "");
  var textOf = (xml) => [
    ...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)
  ].map((m) => plain(m[1])).join("");
  async function unzip(data) {
    const view = new DataView(data), decoder = new TextDecoder();
    let end = data.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 101010256) end--;
    if (end < 0) fail("T\u1EC7p kh\xF4ng ph\u1EA3i .xlsx ho\u1EB7c \u0111\xE3 h\u1ECFng.");
    const files = /* @__PURE__ */ new Map();
    let at = view.getUint32(end + 16, true), unpacked = 0;
    for (let n = view.getUint16(end + 10, true); n > 0; n--) {
      if (view.getUint32(at, true) !== 33639248) fail("T\u1EC7p .xlsx \u0111\xE3 h\u1ECFng.");
      const name = view.getUint16(at + 28, true);
      unpacked += view.getUint32(at + 24, true);
      if (unpacked > maxUnpacked) fail("T\u1EC7p qu\xE1 l\u1EDBn sau khi gi\u1EA3i n\xE9n.");
      files.set(decoder.decode(new Uint8Array(data, at + 46, name)), {
        at: view.getUint32(at + 42, true),
        size: view.getUint32(at + 20, true),
        way: view.getUint16(at + 10, true)
      });
      at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    let used = 0;
    return async (name) => {
      const f = files.get(name);
      if (!f) return "";
      const start = f.at + 30 + view.getUint16(f.at + 26, true) + view.getUint16(f.at + 28, true), bytes = new Uint8Array(data, start, f.size);
      if (f.way === 0) return decoder.decode(bytes);
      if (f.way !== 8) fail("T\u1EC7p .xlsx d\xF9ng ki\u1EC3u n\xE9n kh\xF4ng h\u1ED7 tr\u1EE3.");
      const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const parts = [];
      for (; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        used += value.length;
        if (used > maxUnpacked) {
          await reader.cancel();
          fail("T\u1EC7p qu\xE1 l\u1EDBn sau khi gi\u1EA3i n\xE9n.");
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
  function isDate(id, code) {
    if (id >= 14 && id <= 17 || id === 22) return true;
    return /[dmy]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
  }
  function dayFromSerial(n, from1904) {
    const days = from1904 ? n + 1462 : n < 60 ? n + 1 : n;
    return new Date(Math.round((days - 25569) * 864e5)).toISOString().slice(0, 10);
  }
  var columnOf = (ref) => [.../^[A-Z]+/.exec(ref)?.[0] ?? "A"].reduce(
    (n, c) => n * 26 + c.charCodeAt(0) - 64,
    0
  ) - 1;
  async function readXlsx(data) {
    const file = await unzip(data);
    const book = await file("xl/workbook.xml");
    if (!book) fail("T\u1EC7p kh\xF4ng ph\u1EA3i .xlsx ho\u1EB7c \u0111\xE3 h\u1ECFng.");
    const links = new Map(
      [
        ...(await file("xl/_rels/workbook.xml.rels")).matchAll(
          /<Relationship\s([^>]*)>/g
        )
      ].map((m) => [attr(m[1], "Id"), attr(m[1], "Target")])
    );
    const shared = [
      ...(await file("xl/sharedStrings.xml")).matchAll(
        /<si>([\s\S]*?)<\/si>|<si\/>/g
      )
    ].map((m) => textOf(m[1] ?? ""));
    const styles = await file("xl/styles.xml");
    const codes = new Map(
      [...styles.matchAll(/<numFmt\s([^>]*)>/g)].map((m) => [
        Number(attr(m[1], "numFmtId")),
        attr(m[1], "formatCode")
      ])
    );
    const dated = [
      ...(/<cellXfs[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] ?? "").matchAll(
        /<xf\s([^>]*)>/g
      )
    ].map((m) => {
      const id = Number(attr(m[1], "numFmtId"));
      return isDate(id, codes.get(id) ?? "");
    });
    const old = /<workbookPr[^>]*date1904="(1|true)"/.test(book);
    const sheets = [];
    for (const m of book.matchAll(/<sheet\s([^>]*)>/g)) {
      const target = links.get(attr(m[1], "r:id")) ?? "";
      const xml = await file(
        target.startsWith("/") ? target.slice(1) : "xl/" + target
      );
      const rows = [];
      for (const line of xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)) {
        const row = [];
        for (const c of line[1].matchAll(
          /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g
        )) {
          const head = c[1] ?? "", body = c[2] ?? "", ref = attr(head, "r"), type = attr(head, "t"), raw = plain(/<v[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "");
          const value = type === "s" ? shared[Number(raw)] ?? "" : type === "inlineStr" ? textOf(body) : type === "e" ? "" : type || !raw || !Number.isFinite(Number(raw)) ? raw : dated[Number(attr(head, "s"))] ? dayFromSerial(Number(raw), old) : String(Number(raw));
          const at = ref ? columnOf(ref) : row.length;
          if (at < 200) row[at] = value.trim();
        }
        rows.push(Array.from(row, (v) => v ?? ""));
      }
      sheets.push({
        name: attr(m[1], "name"),
        rows: rows.filter((r) => r.some(Boolean))
      });
    }
    return sheets;
  }
  var table = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 3988292384 ^ n >>> 1 : n >>> 1;
    return n >>> 0;
  });
  var crc = (b) => (b.reduce((c, x) => table[(c ^ x) & 255] ^ c >>> 8, 4294967295) ^ 4294967295) >>> 0;
  var safe = (s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function letter(i) {
    return (i > 25 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + i % 26);
  }
  function writeXlsx(sheets) {
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", pack = "http://schemas.openxmlformats.org/package/2006";
    const files = [
      [
        "[Content_Types].xml",
        `${head}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`
      ],
      [
        "_rels/.rels",
        `${head}<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
      ],
      [
        "xl/workbook.xml",
        `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${safe(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`
      ],
      [
        "xl/_rels/workbook.xml.rels",
        `${head}<Relationships xmlns="${pack}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`
      ],
      // Style 1 is text, so Excel does not turn 00123 into 123 when retyped.
      [
        "xl/styles.xml",
        `${head}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`
      ],
      ...sheets.map((s, i) => [
        `xl/worksheets/sheet${i + 1}.xml`,
        `${head}<worksheet xmlns="${main}"><cols><col min="1" max="${Math.max(1, ...s.rows.map((r) => r.length))}" width="22" style="1" customWidth="1"/></cols><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => v ? `<c r="${letter(x)}${y + 1}" s="${y ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${safe(v)}</t></is></c>` : "").join("")}</row>`).join("")}</sheetData></worksheet>`
      ])
    ];
    const encoder = new TextEncoder(), body = [], index = [];
    let offset = 0;
    for (const [name, content] of files) {
      const n = encoder.encode(name), data = encoder.encode(content);
      const entry = new Uint8Array(46 + n.length), e = new DataView(entry.buffer);
      e.setUint32(0, 33639248, true);
      e.setUint16(4, 20, true);
      e.setUint16(6, 20, true);
      e.setUint16(8, 2048, true);
      e.setUint16(14, 33, true);
      e.setUint32(16, crc(data), true);
      e.setUint32(20, data.length, true);
      e.setUint32(24, data.length, true);
      e.setUint16(28, n.length, true);
      e.setUint32(42, offset, true);
      entry.set(n, 46);
      const local = new Uint8Array(30 + n.length);
      new DataView(local.buffer).setUint32(0, 67324752, true);
      local.set(entry.subarray(6, 32), 4);
      local.set(n, 30);
      index.push(entry);
      body.push(local, data);
      offset += local.length + data.length;
    }
    const size = index.reduce((s, x) => s + x.length, 0), end = new Uint8Array(22), d = new DataView(end.buffer);
    d.setUint32(0, 101010256, true);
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
  async function readSheets(name, data) {
    if (data.byteLength > maxFile) fail("T\u1EC7p v\u01B0\u1EE3t 10 MB. H\xE3y chia nh\u1ECF.");
    if (/\.xls$/i.test(name))
      fail("T\u1EC7p .xls \u0111\u1EDDi c\u0169. M\u1EDF b\u1EB1ng Excel r\u1ED3i l\u01B0u l\u1EA1i th\xE0nh .xlsx.");
    if (/\.xlsx$/i.test(name)) return readXlsx(data);
    if (!/\.(csv|txt|tsv)$/i.test(name)) fail("Ch\u1EC9 nh\u1EADn t\u1EC7p .xlsx ho\u1EB7c .csv.");
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
      return fail("T\u1EC7p CSV c\u1EA7n l\u01B0u \u1EDF d\u1EA1ng UTF-8 \u0111\u1EC3 kh\xF4ng l\u1ED7i d\u1EA5u ti\u1EBFng Vi\u1EC7t.");
    }
    return [{ name, rows: parseText(text) }];
  }
  return __toCommonJS(sheet_exports);
})();
