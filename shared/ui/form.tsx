import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ClipboardEvent,
  type ReactNode,
} from "react";
import { pastedMoney, plainMoney, typedMoney } from "../data/logic/entry";
import { localPreferenceKey } from "./preview-preferences";

// What is wrong, by field name. A form throws it; the dialog shows each line
// under its own box.
export class FormError extends Error {
  constructor(readonly fields: Record<string, string>) {
    super(Object.values(fields)[0]);
    this.name = "FormError";
  }
}
export const Wrong = createContext<Record<string, string>>({});
// Values brought back from a draft, by field name.
export const Seed = createContext<Record<string, string> | undefined>(
  undefined,
);
export function useEntry(name: string | undefined, value: string | number) {
  const seed = useContext(Seed),
    wrong = useContext(Wrong);
  return {
    value: name && seed ? (seed[name] ?? "") : value,
    wrong: name ? wrong[name] : undefined,
  };
}
export function Complaint({ of }: { of?: string }) {
  return of ? (
    <small className="ui-wrong" role="alert">
      {of}
    </small>
  ) : null;
}
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const isControl = (e: Element): e is Control =>
  e instanceof HTMLInputElement ||
  e instanceof HTMLSelectElement ||
  e instanceof HTMLTextAreaElement;
const labelOf = (e: Control) =>
  (
    e.getAttribute("aria-label") ??
    [...(e.labels?.[0]?.childNodes ?? [])]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent)
      .join("") ??
    ""
  )
    .replace(/\s*\*\s*$/, "")
    .trim();
function complaint(e: Control) {
  const v = e.validity,
    label = labelOf(e);
  if (v.customError) return e.validationMessage;
  if (v.valueMissing)
    return (
      (e instanceof HTMLSelectElement || e.getAttribute("role") === "combobox"
        ? "Chọn "
        : "Nhập ") +
      (label.toLowerCase() || "ô này") +
      "."
    );
  if (v.typeMismatch)
    return e.type === "email" ? "Email chưa đúng." : "Chưa đúng dạng.";
  if (v.badInput) return e.type === "date" ? "Ngày chưa đúng." : "Cần nhập số.";
  const at = (n: string) => Number(n).toLocaleString("vi-VN");
  if (e instanceof HTMLInputElement) {
    if (v.rangeUnderflow)
      return e.type === "date"
        ? "Ngày quá sớm."
        : "Từ " + at(e.min) + " trở lên.";
    if (v.rangeOverflow)
      return e.type === "date" ? "Ngày quá muộn." : "Tối đa " + at(e.max) + ".";
    if (v.stepMismatch)
      return e.step === "1" ? "Cần số nguyên." : "Bước nhập là " + e.step + ".";
  }
  return "Kiểm tra " + (label.toLowerCase() || "ô này") + ".";
}
// The form's own boxes, not those of a dialog opened from inside it.
export function inspect(form: HTMLFormElement) {
  const fields: Record<string, string> = {},
    loose: string[] = [];
  let first: Control | undefined;
  for (const e of form.elements) {
    if (!isControl(e) || !e.willValidate || e.validity.valid) continue;
    first ??= e;
    const name = e.name || e.dataset.name,
      text = complaint(e);
    if (name) fields[name] ??= text;
    else loose.push((labelOf(e) ? labelOf(e) + ": " : "") + text);
  }
  return { fields, loose, first };
}
export const controlFor = (form: HTMLFormElement, name: string) =>
  [...form.elements].find(
    (e): e is Control =>
      isControl(e) &&
      e.type !== "hidden" &&
      (e.name === name || e.dataset.name === name),
  );
export function goTo(e: Element | undefined) {
  if (!(e instanceof HTMLElement)) return;
  for (
    let box = e.closest("details");
    box;
    box = box.parentElement?.closest("details") ?? null
  )
    box.open = true;
  e.focus();
  e.scrollIntoView({ block: "center" });
}

// Shows thousands while typing and posts the plain whole number.
export function MoneyInput({
  name,
  value = "",
  onValue,
  ...rest
}: {
  name?: string;
  value?: number | string;
  onValue?: (n: number | undefined) => void;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
}) {
  const [shown, show] = useState(() => typedMoney(String(value))),
    [seen, note] = useState(value),
    box = useRef<HTMLInputElement>(null),
    after = useRef<number>(undefined);
  // The form changed the amount itself, for example after another customer.
  if (seen !== value) {
    note(value);
    if (plainMoney(shown) !== plainMoney(typedMoney(String(value))))
      show(typedMoney(String(value)));
  }
  // Dots come and go, so the caret is kept by the digits behind it.
  useLayoutEffect(() => {
    const node = box.current;
    if (after.current === undefined || !node) return;
    let at = node.value.length;
    for (let left = after.current; left > 0 && at > 0; at--)
      if (/\d/.test(node.value[at - 1])) left--;
    node.setSelectionRange(at, at);
    after.current = undefined;
  }, [shown]);
  function change(next: string) {
    show(next);
    onValue?.(next ? Number(plainMoney(next)) : undefined);
  }
  return (
    <>
      <input
        {...rest}
        ref={box}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        data-name={name}
        value={shown}
        onChange={(e) => {
          const { value: v, selectionEnd } = e.currentTarget;
          after.current = v
            .slice(selectionEnd ?? v.length)
            .replace(/\D/g, "").length;
          change(typedMoney(v));
        }}
        onPaste={(e: ClipboardEvent<HTMLInputElement>) => {
          const {
            value: v,
            selectionStart: a,
            selectionEnd: b,
          } = e.currentTarget;
          // Only a paste over the whole box is read as one amount.
          if (v && !(a === 0 && b === v.length)) return;
          e.preventDefault();
          change(pastedMoney(e.clipboardData.getData("text")));
          // The dialog listens for change events to know it was touched.
          e.currentTarget.dispatchEvent(new Event("input", { bubbles: true }));
        }}
      />
      {name && (
        <input
          type="hidden"
          name={name}
          value={plainMoney(shown)}
          disabled={rest.disabled}
        />
      )}
    </>
  );
}
export function Check({
  name,
  label,
  value = false,
  hint,
  disabled,
}: {
  name: string;
  label: string;
  value?: boolean;
  hint?: string;
  disabled?: boolean;
}) {
  const seed = useContext(Seed),
    wrong = useContext(Wrong)[name];
  return (
    <label className="ui-check">
      <span>
        <input
          type="checkbox"
          name={name}
          defaultChecked={seed ? name in seed : value}
          disabled={disabled}
        />
        {label}
      </span>
      {hint && <small>{hint}</small>}
      <Complaint of={wrong} />
    </label>
  );
}
// Titled part of a form. Rarely used parts start closed but always post.
export function Group({
  name,
  fold = false,
  children,
}: {
  name: string;
  fold?: boolean;
  children: ReactNode;
}) {
  return fold ? (
    <details className="ui-group">
      <summary>{name}</summary>
      <div className="sx-fields">{children}</div>
    </details>
  ) : (
    <section className="ui-group">
      <h3>{name}</h3>
      <div className="sx-fields">{children}</div>
    </section>
  );
}

// Keeps what is being typed for as long as this browser tab lives, so that a
// reload does not lose it.
type Saved = { fields: Record<string, string>; state?: unknown };
type DraftBox = {
  offered: boolean;
  seed?: Saved;
  accept: () => void;
  drop: () => void;
  touch: () => void;
  bind: (form: HTMLFormElement | null) => void;
  keep: (state: unknown) => void;
};
const Draft = createContext<DraftBox | null>(null);
export const useDraft = () => useContext(Draft);
const never = () => () => {};
function stored(key: string) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function parsed(raw: string | null): Saved | undefined {
  try {
    const v = JSON.parse(raw ?? "null") as Saved | null;
    return v && typeof v.fields === "object" ? v : undefined;
  } catch {
    return undefined;
  }
}
export function Drafted({ id, children }: { id: string; children: ReactNode }) {
  const key = localPreferenceKey("vk.crm.nhap." + id),
    raw = useSyncExternalStore(
      never,
      () => stored(key),
      () => null,
    ),
    [answered, answer] = useState(false),
    [seed, plant] = useState<Saved>(),
    form = useRef<HTMLFormElement>(null),
    state = useRef<unknown>(undefined),
    timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const offered = !answered && !!parsed(raw);
  const drop = useCallback(() => {
    clearTimeout(timer.current);
    try {
      sessionStorage.removeItem(key);
    } catch {}
    answer(true);
  }, [key]);
  const touch = useCallback(() => {
    // What was kept earlier stays until the person has said what to do with it.
    if (offered) return;
    answer(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!form.current) return;
      const fields: Record<string, string> = {};
      new FormData(form.current).forEach((v, k) => {
        if (typeof v === "string") fields[k] = v;
      });
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({ fields, state: state.current }),
        );
      } catch {}
    }, 300);
  }, [key, offered]);
  const bind = useCallback((node: HTMLFormElement | null) => {
    form.current = node;
  }, []);
  const keep = useCallback((v: unknown) => {
    state.current = v;
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Draft.Provider
      value={{
        offered,
        seed,
        accept: () => {
          plant(parsed(raw));
          answer(true);
        },
        drop,
        touch,
        bind,
        keep,
      }}
    >
      <Seed.Provider value={seed?.fields} key={seed ? "back" : "new"}>
        {children}
      </Seed.Provider>
    </Draft.Provider>
  );
}
// Boxes that follow another choice take the draft only while it still holds.
export function SeedWhen({
  holds,
  children,
}: {
  holds: boolean;
  children: ReactNode;
}) {
  const seed = useContext(Seed);
  return (
    <Seed.Provider value={holds ? seed : undefined}>{children}</Seed.Provider>
  );
}
// The part of a form that lives outside its boxes, such as the goods lines.
export function useKept<T>(start: () => T): [T, (next: T) => void] {
  const draft = useDraft(),
    [value, set] = useState<T>(() => (draft?.seed?.state as T) ?? start());
  const { keep, touch } = draft ?? {};
  useEffect(() => {
    keep?.(value);
  }, [keep, value]);
  return [
    value,
    (next) => {
      set(next);
      keep?.(next);
      touch?.();
    },
  ];
}
