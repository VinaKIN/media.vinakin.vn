/** CSV UTF-8 theo RFC 4180. Giữ nguyên từng ký tự của ô, kể cả khoảng trắng và số 0 đầu. */
export function parseCsv(bytes: Uint8Array) {
  // fatal: file không phải UTF-8 thì dừng, không thay ký tự.
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw Error("csv_unclosed_quote");
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.length > 1 || r[0] !== "");
}

export function parseTable(bytes: Uint8Array, required: readonly string[]) {
  const [header, ...body] = parseCsv(bytes);
  if (!header || required.some((name) => !header.includes(name))) throw Error("csv_header");
  return body.map((cells, i) => {
    if (cells.length !== header.length) throw Error(`csv_columns_row_${i + 2}`);
    return Object.fromEntries(header.map((name, j) => [name, cells[j]]));
  });
}
