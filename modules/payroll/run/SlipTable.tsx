import { useState } from "react";
import { slipMonth, slipRows, slipNumber } from "./slipRows";
import type { Cycle, Result } from "./model";

export function SlipIdentity({ c, r }: { c: Cycle; r: Result }) {
  const name = r.employee.name;
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <div className="rk-identity">
      <span aria-hidden="true">{initials}</span>
      <div>
        <h2>{name}</h2>
        <small>
          {slipMonth(c.month)}
          {c.seq > 1 ? " · Kỳ " + c.seq : ""}
        </small>
      </div>
    </div>
  );
}

export function SlipTable({
  r,
  masked = false,
  formulas = false,
  combined = false,
}: {
  r: Result;
  masked?: boolean;
  formulas?: boolean;
  combined?: boolean;
}) {
  const [expanded, toggle] = useState("");
  const rows = slipRows(r, formulas && !masked, combined);
  if (r.issue) return <p role="alert">Chưa thể hiển thị phiếu. {r.issue}</p>;
  return (
    <div
      className="rk-statement"
      role="region"
      aria-label="Chi tiết phiếu lương"
      tabIndex={0}
    >
      <table aria-label="Thành phần lương và giá trị bằng đồng">
        <thead>
          <tr>
            <th scope="col">Tên thành phần lương</th>
            <th scope="col">Giá trị</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const hide = masked && i >= 3;
            const open = expanded === row.label && !hide;
            const amount = hide
              ? "••••••"
              : typeof row.value === "number"
                ? slipNumber(row.value)
                : (row.value ?? "—");
            const display = hide ? row.maskedDescription : row.description;
            function select() {
              if (!hide) toggle(open ? "" : row.label);
            }
            return (
              <tr
                key={row.label}
                className={i === rows.length - 1 ? "rk-takehome" : undefined}
              >
                <td>
                  <button
                    type="button"
                    onClick={select}
                    disabled={hide}
                    aria-expanded={open}
                  >
                    <strong>{row.label}</strong>
                    <small>Miêu tả: {display}</small>
                  </button>
                  {open && (
                    <div className="rk-slip-detail">
                      {row.details.length
                        ? row.details.map((entry, j) => (
                            <div key={j}>
                              <span>{entry.label}</span>
                              <b>
                                {typeof entry.value === "number"
                                  ? slipNumber(entry.value)
                                  : entry.value}
                              </b>
                              {entry.formula && <code>{entry.formula}</code>}
                            </div>
                          ))
                        : row.explanation}
                    </div>
                  )}
                  {row.formula && (
                    <code className="rk-slip-rule">{row.formula}</code>
                  )}
                </td>
                <td
                  onClick={select}
                  data-missing={!hide && row.value === undefined}
                >
                  {amount}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
