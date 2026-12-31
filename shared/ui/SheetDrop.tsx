"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FileSpreadsheet, X } from "lucide-react";
import { maxFile } from "../data/logic/sheet";

// One hand-off per mounted list. Never put a file in a URL or browser storage.
const Inbox = createContext<() => File | undefined>(() => undefined);

export function ReceiveSheet({ read }: { read: (file: File) => void }) {
  const take = useContext(Inbox);
  useEffect(() => {
    const file = take();
    if (file) read(file);
  }, [read, take]);
  return null;
}

export function SheetDrop({
  target,
  label,
  open,
  children,
  feature,
}: {
  feature: number | "payroll";
  target: string;
  label: string;
  open?: () => void;
  children: ReactNode;
}) {
  const pending = useRef<File | undefined>(undefined);
  const [over, hover] = useState(false);
  const [issue, warn] = useState("");
  const take = useCallback(() => {
    const file = pending.current;
    pending.current = undefined;
    return file;
  }, []);
  useEffect(() => {
    const eligible = () => {
      const v = (
        window as Window & {
          vkV5?: {
            mount?: boolean;
            current?: () => boolean;
            can?: (row: number, op: number) => boolean;
          };
        }
      ).vkV5;
      if (!v) return true;
      if (!v.mount || !v.current?.() || !v.can) return false;
      const row =
        feature === "payroll"
          ? v.can(10, 0) || v.can(10, 1)
            ? 10
            : 9
          : feature;
      return v.can(row, 4) && (v.can(row, 0) || v.can(row, 1));
    };
    const outsideDialog = (e: DragEvent) =>
      e.target instanceof Element &&
      !e.target.closest(
        'dialog,[role="dialog"],[popover],input[type="file"]',
      ) &&
      !document.querySelector(
        'dialog[open],[role="dialog"][aria-modal="true"]',
      );
    const isFile = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const matches = (e: DragEvent) =>
      e.target instanceof Element && !!e.target.closest(target);
    const clear = () => hover(false);
    const drag = (e: DragEvent) => {
      if (!isFile(e) || !outsideDialog(e)) return;
      e.preventDefault();
      const ok = !!open && matches(e) && eligible();
      if (e.dataTransfer) e.dataTransfer.dropEffect = ok ? "copy" : "none";
      hover(ok);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) clear();
    };
    const drop = (e: DragEvent) => {
      clear();
      if (!isFile(e) || !outsideDialog(e)) return;
      e.preventDefault();
      if (!open || !matches(e) || !eligible()) return;
      // File drops must not also move a task, column or chart underneath.
      e.stopPropagation();
      const files = e.dataTransfer!.files;
      if (files.length !== 1) return warn("Mỗi lần chỉ thả một tệp.");
      const file = files[0];
      if (
        !/\.(xlsx|csv)$/i.test(file.name) ||
        !file.size ||
        file.size > maxFile
      )
        return warn("Chọn tệp XLSX hoặc CSV có dữ liệu, tối đa 10 MB.");
      if (pending.current) return;
      warn("");
      pending.current = file;
      open();
    };
    document.addEventListener("dragover", drag, true);
    document.addEventListener("dragleave", leave);
    document.addEventListener("dragend", clear);
    document.addEventListener("drop", drop, true);
    window.addEventListener("blur", clear);
    return () => {
      document.removeEventListener("dragover", drag, true);
      document.removeEventListener("dragleave", leave);
      document.removeEventListener("dragend", clear);
      document.removeEventListener("drop", drop, true);
      window.removeEventListener("blur", clear);
    };
  }, [open, target, feature]);
  return (
    <Inbox.Provider value={take}>
      {children}
      {((open && over) || issue) && (
        <div
          role={over ? "status" : "alert"}
          style={{
            position: "fixed",
            zIndex: 2147483000,
            left: "50%",
            transform: "translateX(-50%)",
            top: over ? "37%" : "14%",
            width: "min(390px, 90vw)",
            padding: 20,
            boxSizing: "border-box",
            borderRadius: 16,
            color: "#fff",
            background: "#112d4d",
            boxShadow: "0 15px 55px #061e3c42",
            border: "1px solid #d5b779",
            display: "flex",
            alignItems: "center",
            gap: 14,
            pointerEvents: over ? "none" : "auto",
          }}
        >
          <FileSpreadsheet color="#efd39d" size={28} />
          {over ? (
            <span>
              <b>Thả tệp để nhập {label}</b>
              <br />
              XLSX, CSV · Kiểm tra trước khi lưu
            </span>
          ) : (
            <>
              <span>{issue}</span>
              <button
                type="button"
                aria-label="Đóng cảnh báo tệp"
                onClick={() => warn("")}
              >
                <X size={18} />
              </button>
            </>
          )}
        </div>
      )}
    </Inbox.Provider>
  );
}
