import { parseFormula } from "../logic/formula";
import { initial, stateSchema, live } from "../logic/catalog";
import { payrollRequest } from "../transport";
import { verifyTemplate } from "./calculator";
import { apply, project, seedBook } from "./book";
import type { Book, Action, Role, Template } from "./model";
import type { Catalog } from "../logic/catalog";
const storage = "vk.pay.period.preview.1";
function readCatalog() {
  const raw = localStorage.getItem("vk.pay.m2.preview.v1");
  return raw ? stateSchema.parse(JSON.parse(raw)) : initial();
}
export function bookUsages(book: Book, code: string) {
  const uses = (t?: Template) =>
    t?.columns.some(
      (c) =>
        c.code === code ||
        (!!c.formula && parseFormula(c.formula).codes.includes(code)),
    );
  return [
    ...book.templates
      .filter((t) => !t.deleted && uses(t))
      .map((t) => "Mẫu bảng lương " + t.name),
    ...book.periods
      .filter(
        (p) =>
          !p.deleted &&
          (uses(p.layout ?? book.templates.find((t) => t.id === p.template)) ||
            p.rows.some((r) =>
              r.extras.some(
                (x) =>
                  x.code === code ||
                  (!!x.formula && parseFormula(x.formula).codes.includes(code)),
              ),
            )),
      )
      .map((p) => "Bảng lương " + p.name),
  ];
}
export function validateReferences(
  catalog: Catalog,
  b?: Book,
  previous?: Catalog,
) {
  if (!b) {
    const data = localStorage.getItem(storage);
    if (!data) return;
    b = JSON.parse(data) as Book;
  }
  if (previous) {
    const remaining = new Set(catalog.items.filter(live).map((x) => x.code));
    for (const row of previous.items.filter(live)) {
      if (remaining.has(row.code)) continue;
      const where = bookUsages(b, row.code);
      if (where.length)
        throw Error(
          row.code +
            " đang dùng tại " +
            where.join(", ") +
            ". Hãy ngừng theo dõi.",
        );
    }
  }
  for (const t of b.templates)
    if (!t.deleted && t.active) verifyTemplate(t, catalog.items);
}
export const unique = () => crypto.randomUUID();
type ResponseData = {
  book: Book;
  catalog?: Catalog;
  expires?: number;
  ticket?: string;
};
export function session(role: Role, server: boolean) {
  let ticket = "",
    expires = 0;
  let challenge: { period: string; code: string; until: number } | undefined;
  async function request(body?: object) {
    const { response, data } = await payrollRequest("/payroll/lab/period", {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        "idempotency-key": unique(),
        "x-preview-ticket": ticket,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok || !data || (!body && !data.book))
      throw Error(data?.message || "Không mở được kỳ lương. Hãy tải lại.");
    return data;
  }
  function verify(period: string, code?: string) {
    const last = challenge;
    challenge = undefined;
    if (
      !last ||
      last.until < Date.now() ||
      last.period !== period ||
      last.code !== code
    )
      throw Error("Mã sai hoặc hết hạn. Lấy mã mới.");
  }
  function local(
    version?: number,
    command?: Action,
    code?: string,
  ): ResponseData {
    const raw = localStorage.getItem(storage);
    const catalog = readCatalog();
    let state: Book = raw ? JSON.parse(raw) : seedBook(unique);
    if (command) {
      if (state.revision !== version)
        throw Error("Kỳ lương đã thay đổi ở cửa sổ khác. Hãy tải lại.");
      if (command.op === "approve") verify(command.period, code);
      if (
        role === "employee" &&
        state.settings.protect &&
        expires <= Date.now()
      )
        throw Error("Mở khóa lại để tiếp tục.");
      state = apply(
        state,
        role,
        command,
        catalog,
        new Date().toISOString(),
        unique,
      );
    }
    if (command || !raw) localStorage.setItem(storage, JSON.stringify(state));
    if (expires <= Date.now()) expires = 0;
    return {
      book: project(state, role, !!expires),
      catalog,
      expires,
    };
  }
  const atomic = (work: () => ResponseData) =>
    navigator.locks
      ? navigator.locks.request(storage, work)
      : Promise.resolve(work());
  return {
    read: (): Promise<ResponseData> =>
      server ? request() : atomic(() => local()),
    write: (
      version: number,
      command: Action,
      code?: string,
    ): Promise<ResponseData> =>
      server
        ? request({ task: "write", version, command, code })
        : atomic(() => local(version, command, code)),
    async challenge(period: string): Promise<string> {
      if (server) return (await request({ task: "challenge", period })).code;
      const code = String(
        100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000),
      );
      challenge = { code, period, until: Date.now() + 120000 };
      return code;
    },
    async unlock(code: string): Promise<ResponseData> {
      if (server) {
        const data = await request({ task: "unlock", code });
        ticket = data.ticket;
        return data;
      }
      verify("", code);
      expires = Date.now() + 300000;
      return atomic(() => local());
    },
  };
}
