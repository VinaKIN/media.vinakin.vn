"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

// Giữ nguyên nút và liên kết đã lọc theo quyền, kể cả khi xoay màn hình.
export function SectionNav({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const bar = useRef<HTMLElement>(null);
  const control = useRef<HTMLButtonElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const nav = bar.current;
    if (!nav) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const style = getComputedStyle(nav);
        if (style.display !== "flex") {
          setOpen(false);
          setOverflow(false);
          return;
        }
        if (open) return;
        const active = nav.querySelector<HTMLElement>('[aria-pressed="true"]');
        const span = nav.parentElement?.clientWidth ?? nav.clientWidth;
        setOverflow(nav.scrollWidth > span + 1);
        if (active) {
          const box = active.getBoundingClientRect(),
            rail = nav.getBoundingClientRect();
          if (box.right > rail.right || box.left < rail.left)
            nav.scrollLeft += box.left - rail.left;
        }
      });
    };
    const resize = new ResizeObserver(measure);
    resize.observe(nav);
    if (nav.parentElement) resize.observe(nav.parentElement);
    const changes = new MutationObserver(measure);
    changes.observe(nav, {
      subtree: true,
      childList: true,
      attributeFilter: ["aria-pressed"],
    });
    measure();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      changes.disconnect();
    };
  }, [open]);
  return (
    <div
      className="vk-sections"
      data-expanded={open}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          setOpen(false);
          control.current?.focus();
        }
      }}
    >
      <nav
        id={id}
        ref={bar}
        aria-label={label}
        className={className}
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest("button,a"))
            setOpen(false);
        }}
      >
        {children}
      </nav>
      {overflow && (
        <button
          type="button"
          ref={control}
          className="vk-all-sections"
          aria-controls={id}
          aria-expanded={open}
          aria-label={(open ? "Thu gọn mục " : "Xem thêm mục ") + label}
          onClick={() => setOpen(!open)}
        >
          {open ? "Thu gọn" : "Thêm"}
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      )}
    </div>
  );
}
