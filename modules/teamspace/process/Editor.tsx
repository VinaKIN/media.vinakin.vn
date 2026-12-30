import { useRef } from "react";
import { Bold, Italic, List, Trash2 } from "lucide-react";
export function Formatted({ value }: { value: string }) {
  return (
    <>
      {value
        .split(/(\*\*[^*\n]+\*\*|_[^_\n]+_)/g)
        .map((s, i) =>
          i % 2 === 0 ? (
            s
          ) : s.startsWith("**") ? (
            <strong key={i}>{s.slice(2, -2)}</strong>
          ) : (
            <em key={i}>{s.slice(1, -1)}</em>
          ),
        )}
    </>
  );
}
export function Editor({
  value,
  set,
  title,
}: {
  value: string;
  set: (v: string) => void;
  title: string;
}) {
  const el = useRef<HTMLTextAreaElement>(null);
  function change(mark: string) {
    const a = el.current!;
    const start = a.selectionStart,
      end = a.selectionEnd,
      selection = value.slice(start, end);
    const txt =
      mark === "• "
        ? selection
            .split("\n")
            .map((s) => mark + s)
            .join("\n")
        : mark + selection + mark;
    set(value.slice(0, start) + txt + value.slice(end));
    requestAnimationFrame(() => {
      a.focus();
      a.setSelectionRange(start + mark.length, end + mark.length);
    });
  }
  return (
    <div className="bp-editor">
      <div className="bp-line">
        {(
          [
            ["**", "In đậm", Bold],
            ["_", "In nghiêng", Italic],
            ["• ", "Danh sách", List],
          ] as const
        ).map(([m, label, Icon]) => (
          <button key={m} type="button" title={label} onClick={() => change(m)}>
            <Icon size={15} />
          </button>
        ))}
      </div>
      <textarea
        aria-label={title}
        ref={el}
        value={value}
        rows={3}
        onChange={(e) => set(e.target.value)}
      />
      {value && (
        <p>
          <Formatted value={value} />
        </p>
      )}
    </div>
  );
}
export function GridInput({
  value,
  set,
}: {
  value: string;
  set: (v: string) => void;
}) {
  const rows = value ? value.split("\n") : [""];
  return (
    <div>
      {rows.map((s, i) => (
        <div className="bp-line" key={i}>
          <input
            placeholder={"Dòng " + (i + 1)}
            aria-label={"Dòng " + (i + 1)}
            value={s}
            onChange={(e) =>
              set(rows.map((v, k) => (k === i ? e.target.value : v)).join("\n"))
            }
          />
          <button
            title="Xóa dòng"
            type="button"
            onClick={() => set(rows.filter((_, k) => k !== i).join("\n"))}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => set(value + "\n")}>
        Thêm dòng
      </button>
    </div>
  );
}
