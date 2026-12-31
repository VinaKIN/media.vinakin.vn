export type Tile = { id: string; width: number; hidden?: boolean };
export type BoardView = { title: string; id: string; width?: number };
export type Choice = { user: string; board: string; admin: boolean };

export function boardKeys(
  board: string,
  user: string,
  v5?: { mount?: boolean; profile?: string },
) {
  const prefix =
    "vk.board.1." + (v5 ? "v5." : "local.") + encodeURIComponent(board);
  return {
    common: prefix + ".common",
    mine:
      prefix +
      ".mine." +
      encodeURIComponent(JSON.stringify([v5?.profile || "", user])),
  };
}

export function cleanLayout(available: Tile[], saved: string | null): Tile[] {
  const items = new Map(available.map((t) => [t.id, t]));
  const fallback = [...items.values()];
  if (!saved || saved.length > 32000) return fallback;
  try {
    const rows: unknown = JSON.parse(saved);
    if (!Array.isArray(rows)) return fallback;
    const picked: Tile[] = [];
    for (const row of rows) {
      if (!row || typeof row.id !== "string" || !items.has(row.id)) continue;
      const item = items.get(row.id)!;
      picked.push({
        id: item.id,
        width: [2, 3, 4, 6].includes(row.width) ? row.width : item.width,
        hidden: row.hidden === true,
      });
      items.delete(row.id);
    }
    const result = [...picked, ...items.values()];
    return result.some((t) => !t.hidden) ? result : fallback;
  } catch {
    return fallback;
  }
}

export function moveTile(rows: Tile[], id: string, to: number) {
  const from = rows.findIndex((t) => t.id === id);
  if (from < 0 || from === to || to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

// Layout preferences only. The underlying module decides which data may be rendered.
export function saveBoard(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  keys: ReturnType<typeof boardKeys>,
  common: boolean,
  canManage: boolean,
  previous: string | null,
  rows: Tile[] | null,
  legacy = false,
) {
  if (common && !canManage)
    throw Error("Tài khoản này chỉ được lưu bố cục cá nhân.");
  const key = common ? keys.common : keys.mine;
  if (storage.getItem(key) !== previous)
    throw Error("Bố cục đã đổi ở thẻ khác. Hủy bản sửa rồi mở lại.");
  if (!rows) {
    if (!common && legacy) storage.setItem(key, "[]");
    else storage.removeItem(key);
    return;
  }
  if (!rows.some((t) => !t.hidden)) throw Error("Cần giữ ít nhất một thẻ.");
  storage.setItem(
    key,
    JSON.stringify(
      rows.map(({ id, width, hidden }) => ({ id, width, hidden: !!hidden })),
    ),
  );
}
