// Stable original column indexes, independent of hiding and dragging.
export function displayColumns(
  order: number[],
  saved: number[],
  hidden: number[],
) {
  return [...new Set([0, ...saved, ...order])].filter(
    (i) => order.includes(i) && (!i || !hidden.includes(i)),
  );
}

export function hiddenColumns(value: string, available: number[]) {
  return [
    ...new Set(
      value
        .split(",")
        .filter((s) => /^\d+$/.test(s))
        .map(Number)
        .filter((i) => i > 0 && available.includes(i)),
    ),
  ];
}

export const resizeWidth = (n: number) =>
  Math.round(Math.min(460, Math.max(100, n)));

export function sortKeys(
  first: number,
  desc: boolean,
  extra: string,
  size: number,
) {
  const keys: [number, number][] = [];
  if (!Number.isInteger(first) || first < 0 || first >= size) return keys;
  keys.push([first, desc ? -1 : 1]);
  for (const s of extra.split(",")) {
    if (!/^-?\d+$/.test(s)) continue;
    const index = Math.abs(Number(s));
    if (index < size && !keys.some(([k]) => k === index))
      keys.push([index, s.startsWith("-") ? -1 : 1]);
  }
  return keys;
}
