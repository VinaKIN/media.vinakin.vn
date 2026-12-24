// QR codes for invite links: byte mode, error level M, versions 1 to 10
// (up to 213 bytes). Written here because the project adds no libraries.
const eccPerBlock = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const blockCount = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

// GF(256) with the polynomial QR uses.
const exp = new Uint8Array(512),
  log = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  exp[i] = exp[i + 255] = x;
  log[x] = i;
  x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const mul = (a: number, b: number) => (a && b ? exp[log[a] + log[b]] : 0);
function divisor(degree: number) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = Array<number>(poly.length + 1).fill(0);
    poly.forEach((c, j) => {
      next[j] ^= c;
      next[j + 1] ^= mul(c, exp[i]);
    });
    poly = next;
  }
  return poly.slice(1);
}
function remainder(data: number[], by: number[]) {
  const rest = Array<number>(by.length).fill(0);
  for (const b of data) {
    const factor = b ^ rest.shift()!;
    rest.push(0);
    by.forEach((c, i) => (rest[i] ^= mul(c, factor)));
  }
  return rest;
}

const alignAt = (version: number) => {
  if (version === 1) return [];
  const size = version * 4 + 17;
  return version < 7 ? [6, size - 7] : [6, (size - 1) / 2, size - 7];
};
// Modules left for data and error correction.
function rawBits(version: number) {
  let n = (16 * version + 128) * version + 64;
  if (version > 1) {
    const a = Math.floor(version / 7) + 2;
    n -= (25 * a - 10) * a - 55;
    if (version > 6) n -= 36;
  }
  return n;
}

const masks = [
  (x: number, y: number) => (x + y) % 2,
  (_: number, y: number) => y % 2,
  (x: number) => x % 3,
  (x: number, y: number) => (x + y) % 3,
  (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3),
  (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2,
  (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];

export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 0,
    capacity = 0,
    countBits = 8;
  for (let v = 1; v <= 10 && !version; v++) {
    const words =
      Math.floor(rawBits(v) / 8) - eccPerBlock[v - 1] * blockCount[v - 1];
    countBits = v < 10 ? 8 : 16;
    if (4 + countBits + bytes.length * 8 <= words * 8) {
      version = v;
      capacity = words;
    }
  }
  if (!version) throw Error("Liên kết quá dài để tạo mã QR.");

  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, countBits);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, capacity * 8 - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity * 8; pad ^= 0xec ^ 0x11)
    put(pad, 8);
  const data = Array.from({ length: capacity }, (_, i) =>
    bits.slice(i * 8, i * 8 + 8).reduce((n, b) => n * 2 + b, 0),
  );

  // Blocks, each with its own error correction, then interleaved.
  const count = blockCount[version - 1],
    ecc = eccPerBlock[version - 1],
    short = Math.floor(capacity / count),
    longFrom = count - (capacity % count),
    by = divisor(ecc);
  const blocks: { data: number[]; ecc: number[] }[] = [];
  for (let i = 0, at = 0; i < count; i++) {
    const part = data.slice(at, (at += short + (i >= longFrom ? 1 : 0)));
    blocks.push({ data: part, ecc: remainder(part, by) });
  }
  const words: number[] = [];
  for (let i = 0; i <= short; i++)
    for (const b of blocks) if (i < b.data.length) words.push(b.data[i]);
  for (let i = 0; i < ecc; i++) for (const b of blocks) words.push(b.ecc[i]);

  const size = version * 4 + 17,
    grid = Array.from({ length: size }, () => Array<boolean>(size).fill(false)),
    fixed = grid.map((row) => row.slice());
  const set = (x: number, y: number, dark: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    grid[y][x] = dark;
    fixed[y][x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
  const align = alignAt(version),
    end = align.length - 1;
  align.forEach((cx, i) =>
    align.forEach((cy, j) => {
      // Three corners belong to the finder squares.
      if ((!i && !j) || (!i && j === end) || (i === end && !j)) return;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  const drawFormat = (mask: number) => {
    // Level M is 00, so the five data bits are the mask alone.
    let rest = mask;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const code = ((mask << 10) | rest) ^ 0x5412,
      bit = (i: number) => ((code >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0);
  if (version > 6) {
    let rest = version;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const code = (version << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3),
        b = Math.floor(i / 3),
        dark = ((code >>> i) & 1) === 1;
      set(a, b, dark);
      set(b, a, dark);
    }
  }
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++)
      for (let j = 0; j < 2; j++) {
        const x = right - j,
          y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
        if (fixed[y][x] || k >= words.length * 8) continue;
        grid[y][x] = ((words[k >>> 3] >>> (7 - (k & 7))) & 1) === 1;
        k++;
      }
  }
  const flip = (mask: number) => {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (!fixed[y][x] && masks[mask](x, y) === 0) grid[y][x] = !grid[y][x];
  };
  let best = 0,
    least = Infinity;
  for (let m = 0; m < 8; m++) {
    flip(m);
    drawFormat(m);
    const p = penalty(grid);
    if (p < least) {
      least = p;
      best = m;
    }
    flip(m);
  }
  flip(best);
  drawFormat(best);
  return grid;
}

function penalty(grid: boolean[][]) {
  const size = grid.length;
  let total = 0,
    dark = 0;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))];
  for (const row of lines) {
    let run = 1;
    for (let i = 1; i <= size; i++)
      if (i < size && row[i] === row[i - 1]) run++;
      else {
        if (run >= 5) total += run - 2;
        run = 1;
      }
    const s = row.map((d) => (d ? 1 : 0)).join("");
    for (const look of ["10111010000", "00001011101"])
      for (let at = s.indexOf(look); at >= 0; at = s.indexOf(look, at + 1))
        total += 40;
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (grid[y][x]) dark++;
      if (
        x &&
        y &&
        grid[y][x] === grid[y - 1][x] &&
        grid[y][x] === grid[y][x - 1] &&
        grid[y][x] === grid[y - 1][x - 1]
      )
        total += 3;
    }
  return total + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
}

// One path, with the quiet border scanners need around it.
export function qrPath(text: string) {
  const grid = qr(text);
  return {
    size: grid.length + 8,
    path: grid
      .flatMap((row, y) =>
        row.map((d, x) => (d ? `M${x + 4} ${y + 4}h1v1h-1z` : "")),
      )
      .join(""),
  };
}
