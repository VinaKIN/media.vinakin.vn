import {
  type Art,
  type Surface,
  type Block,
  kinds,
  designError,
} from "./studio";
import { brands, categories } from "./logic";
function object(x: unknown): x is Record<string, unknown> {
  return x !== null && typeof x === "object" && !Array.isArray(x);
}
function bounded(x: unknown, lo: number, hi: number) {
  return typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
}
function validBlock(x: unknown): x is Block {
  if (!object(x)) return false;
  return (
    typeof x.kind === "string" &&
    Object.hasOwn(kinds, x.kind) &&
    typeof x.text === "string" &&
    typeof x.url === "string" &&
    (x.image === undefined ||
      (x.kind === "picture" &&
        typeof x.image === "string" &&
        /^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(
          x.image,
        ))) &&
    bounded(x.size, 10, 60) &&
    bounded(x.radius, 0, 48) &&
    typeof x.font === "string" &&
    ["Arial", "Georgia", "Verdana", "Tahoma", "Times New Roman"].includes(
      x.font,
    ) &&
    [x.color, x.bg].every(
      (c) => typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c),
    ) &&
    typeof x.align === "string" &&
    ["left", "center", "right"].includes(x.align) &&
    [x.bold, x.italic, x.underline, x.columns].every(
      (c) => typeof c === "boolean",
    ) &&
    Array.isArray(x.spacing) &&
    x.spacing.length === 4 &&
    x.spacing.every((n) => bounded(n, 0, 64))
  );
}
function valid(x: unknown, surface: Surface): x is Art {
  return (
    object(x) &&
    x.surface === surface &&
    typeof x.name === "string" &&
    typeof x.thank === "string" &&
    typeof x.interest === "string" &&
    categories.includes(x.interest) &&
    typeof x.brand === "string" &&
    brands.includes(x.brand) &&
    typeof x.requirePhone === "boolean" &&
    typeof x.requireMail === "boolean" &&
    Array.isArray(x.blocks) &&
    x.blocks.length <= 120 &&
    x.blocks.every(validBlock)
  );
}
export const maxBytes = 12 * 1024 * 1024;
export function readTemplate(source: string, surface: Surface) {
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    throw Error("Tệp mẫu không đọc được.");
  }
  if (!object(data) || data.version !== 1 || !valid(data.design, surface))
    throw Error("Cần tệp thiết kế đúng loại " + surface + ".");
  const issue = designError(data.design);
  if (issue) throw Error(issue);
  return data.design;
}
export function packTemplate(a: Art) {
  const source = JSON.stringify({ version: 1, design: a });
  if (
    new TextEncoder().encode(source).length > maxBytes ||
    !valid(a, a.surface) ||
    designError(a)
  )
    throw Error("Kiểm tra bản thiết kế, tối đa 120 khối và 12 MB.");
  return source;
}
