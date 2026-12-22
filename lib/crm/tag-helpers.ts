import {
  CRM_SCREEN_MAP,
  verifiedScreenOrder,
  tags,
  type Slug,
} from "../../config/crm-tags.config";
const lookup = new Map<string, Slug>();
for (const t of tags) {
  lookup.set(t.slug, t.slug);
  if ("alias" in t && t.alias) lookup.set(t.alias, t.slug);
}
export function parseTagString(value: string | null | undefined) {
  const slugs = new Set<Slug>(),
    unknown = new Set<string>();
  for (const part of (value ?? "").split(/[,;\r\n]/)) {
    const key = part.trim();
    if (!key) continue;
    const s = lookup.get(key);
    if (s) slugs.add(s);
    else unknown.add(key);
  }
  return { slugs: [...slugs], unknown: [...unknown] };
}
export function formatBadgeTags(input: readonly Slug[]) {
  if (input.some((s) => !tags.some((t) => t.slug === s)))
    throw Error("Unknown slug");
  return [...new Set(input)].join(", ");
}
export function getTagsByModule(slug: string) {
  const root = tags.find((t) => t.kind === "module" && t.slug === slug);
  return root
    ? [
        root,
        ...tags.filter(
          (t) => t.kind !== "module" && t.modules.some((s) => s === slug),
        ),
      ]
    : [];
}
export type OrderedScreens = readonly (readonly [string, readonly string[]])[];
export class MapError extends Error {
  constructor(
    readonly code: "CRM_MAP_UNCONFIGURED" | "CRM_MAP_INVALID",
    readonly positions: number[] = [],
  ) {
    super(
      code === "CRM_MAP_UNCONFIGURED"
        ? "CRM_SCREEN_MAP chưa cấu hình"
        : "Sai đối chiếu tại vị trí " + positions.join(", "),
    );
  }
}
export function validateScreens(
  data: OrderedScreens,
  reference: OrderedScreens,
) {
  const counts = [3, 4, 5, 3, 5, 5, 9, 2, 2, 8],
    used = new Set<string>(),
    seen = new Set<string>();
  if (!Array.isArray(data) || !Array.isArray(reference))
    throw new MapError("CRM_MAP_INVALID", [1]);
  const invalid: number[] = [];
  for (let i = 0; i < Math.max(10, data.length, reference.length); i++) {
    const pair = data[i];
    if (!Array.isArray(pair) || pair.length !== 2 || i >= 10) {
      invalid.push(i + 1);
      continue;
    }
    const [key, ids] = pair;
    if (
      typeof key !== "string" ||
      !key.trim() ||
      seen.has(key) ||
      !Array.isArray(ids) ||
      ids.length !== counts[i] ||
      new Set(ids).size !== ids.length ||
      ids.some((id: unknown) => !tags.some((t) => t.slug === id)) ||
      JSON.stringify(pair) !== JSON.stringify(reference[i])
    ) {
      invalid.push(i + 1);
      continue;
    }
    seen.add(key);
    for (const id of ids) used.add(id);
  }
  if (invalid.length) throw new MapError("CRM_MAP_INVALID", invalid);
  return tags.filter((t) => !used.has(t.slug)).map((t) => t.slug);
}
export function screenReader(
  map: OrderedScreens | null,
  reference: OrderedScreens | null = map,
) {
  return (key: string) => {
    if (map === null) throw new MapError("CRM_MAP_UNCONFIGURED");
    if (!reference) throw new MapError("CRM_MAP_INVALID", [1]);
    validateScreens(map, reference);
    return (map.find(([k]) => k === key)?.[1] ?? []).map((s) => {
      const t = tags.find((t) => t.slug === s);
      if (!t)
        throw new MapError("CRM_MAP_INVALID", [
          map.findIndex(([k]) => k === key) + 1,
        ]);
      return t;
    });
  };
}
export const getTagsByScreen = screenReader(
  CRM_SCREEN_MAP,
  verifiedScreenOrder,
);
export function screenState() {
  try {
    getTagsByScreen("");
    return { status: "verified" } as const;
  } catch (e) {
    if (!(e instanceof MapError)) throw e;
    if (e.code === "CRM_MAP_UNCONFIGURED")
      return { status: "unconfigured", reason: "missing_screen_map" } as const;
    return {
      status: "invalid",
      reason: e.code,
      positions: e.positions,
    } as const;
  }
}
