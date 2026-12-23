import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { Dialog } from "../SalesUI";
import { useLayout } from "../useLayout";
import {
  arrange,
  blocksOf,
  boards,
  moveBlock,
  sizeNames,
  type BoardId,
  type Size,
} from "../../../lib/crm/layout";

export function Customize({
  board,
  close,
}: {
  board: BoardId;
  close: () => void;
}) {
  const { layout, change } = useLayout();
  const [draft, set] = useState(() => arrange(board, layout.blocks[board])),
    [held, hold] = useState(""),
    [said, say] = useState("");
  const move = (id: string, to: number) => {
    const next = moveBlock(draft, id, to);
    set(next);
    const at = next.findIndex((b) => b.id === id);
    say(next[at].name + ": vị trí " + (at + 1) + " trên " + next.length);
  };
  return (
    <Dialog
      title={"Tùy chỉnh · " + boards[board].name}
      onClose={close}
      onSave={() => {
        if (
          change((now) => ({
            blocks: { ...now.blocks, [board]: blocksOf(draft) },
          }))
        )
          close();
      }}
    >
      <p>
        Bốn thẻ đầu trang luôn hiện. Kéo thả hoặc dùng nút mũi tên để đổi thứ
        tự. Khối cuối hàng tự giãn cho kín hàng.
      </p>
      <ol className="sx-arrange">
        {draft.map((b, i) => (
          <li
            key={b.id}
            draggable
            data-held={held === b.id || undefined}
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", b.id);
              hold(b.id);
            }}
            onDragEnd={() => hold("")}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              move(e.dataTransfer.getData("text/plain"), i);
            }}
          >
            <label>
              <input
                type="checkbox"
                checked={!b.off}
                onChange={(e) =>
                  set(
                    draft.map((x) =>
                      x.id === b.id ? { ...x, off: !e.target.checked } : x,
                    ),
                  )
                }
              />
              {b.name}
            </label>
            <select
              aria-label={"Cỡ khối " + b.name}
              value={b.size}
              onChange={(e) =>
                set(
                  draft.map((x) =>
                    x.id === b.id
                      ? { ...x, size: Number(e.target.value) as Size }
                      : x,
                  ),
                )
              }
            >
              {Object.entries(sizeNames).map(([v, name]) => (
                <option key={v} value={v}>
                  {name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={"Đưa lên: " + b.name}
              disabled={!i}
              onClick={() => move(b.id, i - 1)}
            >
              <ArrowUp size={16} />
            </button>
            <button
              type="button"
              aria-label={"Đưa xuống: " + b.name}
              disabled={i === draft.length - 1}
              onClick={() => move(b.id, i + 1)}
            >
              <ArrowDown size={16} />
            </button>
          </li>
        ))}
      </ol>
      <p role="status" className="sx-said">
        {said}
      </p>
      <button
        type="button"
        onClick={() => {
          set(arrange(board));
          say("Đã trả về mặc định. Bấm Lưu để áp dụng.");
        }}
      >
        Khôi phục mặc định
      </button>
    </Dialog>
  );
}
