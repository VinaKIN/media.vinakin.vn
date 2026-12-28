import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, ArrowRight } from "lucide-react";
export function Editor({
  title,
  dirty,
  close,
  children,
  buttons,
  submit,
  error,
}: {
  title: string;
  dirty: boolean;
  close: () => void;
  children: ReactNode;
  buttons: ReactNode;
  submit: () => void;
  error?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [ask, confirm] = useState(false);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    ref.current?.querySelector(".vk-body")?.scrollTo(0, 0);
  }, [title]);
  const exit = () => (dirty ? confirm(true) : close());
  return (
    <dialog
      className="vk-editor"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (ask) confirm(false);
        else exit();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!ask) submit();
        }}
      >
        <div className="vk-bar">
          <h2>{title}</h2>
          <button type="button" aria-label="Đóng biểu mẫu" onClick={exit}>
            <X size={18} />
          </button>
        </div>
        <div className="vk-body" inert={ask}>
          {children}
        </div>
        <div className="vk-bottom">
          {error && (
            <p className="sc-warn" role="alert">
              {error}
            </p>
          )}
          <div className="vk-tools">
            {ask ? (
              <>
                <strong>Bỏ thay đổi chưa lưu?</strong>
                <button type="button" onClick={() => confirm(false)}>
                  Tiếp tục sửa
                </button>
                <button type="button" onClick={close}>
                  Bỏ thay đổi
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={exit}>
                  Hủy
                </button>
                {buttons}
              </>
            )}
          </div>
        </div>
      </form>
    </dialog>
  );
}
export function Changes({ pairs }: { pairs: [string, string, string][] }) {
  const diff = pairs.filter(([, a, b]) => a !== b);
  return (
    <div className="vk-diff">
      <b>{diff.length} thay đổi</b>
      {diff.map(([name, was, now]) => (
        <div key={name}>
          <strong>{name}</strong>
          <span>{was || "Trống"}</span>
          <ArrowRight size={15} />
          <b>{now || "Trống"}</b>
        </div>
      ))}
    </div>
  );
}
