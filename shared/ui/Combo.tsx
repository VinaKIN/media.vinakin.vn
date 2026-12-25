import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { wordKey } from "../../modules/settings/public";
import { indexChoices, searchChoices, type Choice } from "../data/logic/entry";
import { Complaint, useEntry } from "./form";

export type { Choice };
const limit = 20;

// A pick list that can be searched. Without `free` only a listed value counts;
// with it, new words are kept and marked as outside the shared list.
export function Combo({
  name,
  label,
  value = "",
  options,
  required = false,
  disabled = false,
  free = false,
  hint,
  onPick,
  clears = false,
  action,
}: {
  name?: string;
  label: string;
  value?: string;
  options: readonly Choice[];
  required?: boolean;
  disabled?: boolean;
  free?: boolean;
  hint?: string;
  onPick?: (value: string) => void;
  // Empties itself after each pick, for adding one thing after another.
  clears?: boolean;
  // Words it gives back are taken as the choice.
  action?: { label: string; run: (typed: string) => string | void };
}) {
  const entry = useEntry(name, value);
  const id = useId(),
    box = useRef<HTMLInputElement>(null);
  const all = useMemo(() => indexChoices(options), [options]);
  const textFor = (v: string) => all.find((o) => o.v === v)?.text ?? v;
  const [chosen, choose] = useState(String(entry.value)),
    [typed, type] = useState<string>(),
    [open, show] = useState(false),
    [at, move] = useState(0);
  // Controlled use: the parent changed the value under the field.
  const [seen, note] = useState(value);
  if (seen !== value) {
    note(value);
    choose(value);
    type(undefined);
  }
  const text = typed ?? textFor(chosen);
  const found = useMemo(() => searchChoices(all, typed ?? ""), [all, typed]);
  const shown = found.slice(0, limit),
    // The last line, "Thêm ...", is reached with the arrow keys too.
    last = shown.length + (action ? 1 : 0);
  function take(v: string) {
    choose(clears ? "" : v);
    type(undefined);
    show(false);
    onPick?.(v);
  }
  function act() {
    const made = action?.run((typed ?? "").trim());
    if (made) take(made);
    else {
      type(undefined);
      show(false);
    }
  }
  function settle() {
    show(false);
    if (typed === undefined) return;
    const exact = all.find((o) => wordKey(o.text) === wordKey(typed));
    if (exact) take(exact.v);
    else if (!typed.trim() || free) take(typed.trim());
    // Half-typed words are not a choice; go back to the last one.
    else type(undefined);
  }
  function key(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show(true);
      move(
        (i) =>
          (i + (e.key === "ArrowDown" ? 1 : -1) + last) % Math.max(1, last),
      );
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (action && at === shown.length && (at > 0 || !free)) act();
      else if (shown[at] && (typed || !free)) take(shown[at].v);
      else settle();
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      type(undefined);
      show(false);
    }
  }
  const outside =
    free && !!chosen && typed === undefined && !all.some((o) => o.v === chosen);
  return (
    <div
      className="ui-combo"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) settle();
      }}
    >
      <label htmlFor={id}>
        {label}
        {required ? " *" : ""}
      </label>
      <div className="ui-combo-box">
        <input
          ref={box}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-controls={id + "l"}
          aria-autocomplete="list"
          aria-activedescendant={open && at < last ? id + "o" + at : undefined}
          placeholder={"Chọn " + label.toLowerCase()}
          required={required}
          disabled={disabled}
          data-name={name}
          aria-invalid={!!entry.wrong || undefined}
          value={text}
          onFocus={(e) => e.currentTarget.select()}
          onClick={() => show(true)}
          onChange={(e) => {
            type(e.target.value);
            move(0);
            show(true);
          }}
          onKeyDown={key}
        />
        <ChevronDown size={15} aria-hidden />
        {open && (
          <div className="ui-combo-list" role="listbox" id={id + "l"}>
            {shown.map((o, i) => (
              <button
                type="button"
                role="option"
                tabIndex={-1}
                id={id + "o" + i}
                key={o.v}
                aria-selected={i === at}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  take(o.v);
                  box.current?.focus();
                }}
              >
                {o.text}
              </button>
            ))}
            {found.length > limit && (
              <p>
                Còn {found.length - limit} kết quả. Gõ tên, mã hoặc số điện
                thoại để tìm.
              </p>
            )}
            {!found.length && (
              <p>
                {free && typed?.trim()
                  ? "Chưa có trong danh mục, vẫn lưu được."
                  : "Không tìm thấy."}
              </p>
            )}
            {action && (
              <button
                type="button"
                role="option"
                tabIndex={-1}
                id={id + "o" + shown.length}
                aria-selected={at === shown.length}
                className="ui-combo-add"
                onPointerDown={(e) => e.preventDefault()}
                onClick={act}
              >
                + {action.label}
              </button>
            )}
          </div>
        )}
      </div>
      {name && (
        <input
          type="hidden"
          name={name}
          value={typed !== undefined && free ? typed.trim() : chosen}
          disabled={disabled}
        />
      )}
      <Complaint of={entry.wrong} />
      {outside && <small className="gold">Ngoài danh mục</small>}
      {hint && <small>{hint}</small>}
    </div>
  );
}
