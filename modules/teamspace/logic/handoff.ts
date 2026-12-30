import { z } from "zod";
import type { Row } from "./directory";
import type { targets } from "./people-data";
type Target = (typeof targets)[number];
type Registers = {
  editor: boolean;
  demo: boolean;
  attendance?: Set<string>;
  payroll?: Map<string, boolean>;
};
export function crossCheck(people: Row[], s: Registers) {
  if (!s.editor) return [];
  return people.map((p) => {
    const a = p.info.standard?.attendance || p.id,
      b = p.info.standard?.payroll || p.id;
    const attendance = s.demo
      ? "Tách sổ"
      : !s.attendance?.size
        ? "Chưa có sổ"
        : s.attendance.has(a)
          ? "Khớp mã"
          : "Thiếu mã";
    const payroll = s.demo
      ? "Tách sổ"
      : !s.payroll?.size
        ? "Chưa có sổ"
        : !s.payroll.has(b)
          ? "Thiếu mã"
          : s.payroll.get(b) !== p.active
            ? "Lệch trạng thái"
            : "Khớp mã";
    return {
      id: p.id,
      attendance,
      payroll,
      issue: !s.demo && (attendance !== "Khớp mã" || payroll !== "Khớp mã"),
    };
  });
}
export function envelope(
  tenant: string,
  request: string,
  x: { target: Target; code: number; id: string; linkCode?: string },
) {
  return {
    tenant,
    target: x.target,
    code: x.code,
    reference: request + "/" + x.code,
    employee: x.linkCode || x.id,
  };
}
export type Envelope = ReturnType<typeof envelope>;
export function validAck(sent: Envelope, answer: unknown) {
  const result = z
    .strictObject({
      tenant: z.literal(sent.tenant),
      code: z.literal(sent.code),
      target: z.literal(sent.target),
      reference: z.literal(sent.reference),
      employee: z.literal(sent.employee),
      receipt: z.string().regex(/^[A-Za-z0-9_-]{2,64}$/),
    })
    .safeParse(answer);
  return result.success ? result.data.receipt : undefined;
}
