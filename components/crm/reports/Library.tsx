import { Star } from "lucide-react";
import { useState } from "react";
import { useSales } from "../useSales";
import { useLayout } from "../useLayout";
import { useSavedFilters } from "../record/SavedFilters";

export const qualityTab = "Chất lượng dữ liệu";
export const reportFolders: Record<string, string[]> = {
  "Bán hàng": ["Doanh số", "Cơ hội", "Báo giá", "Nhân viên", "Mục tiêu"],
  "Khách hàng & công nợ": ["Khách hàng", "Công nợ", "Nguồn khách", qualityTab],
  "Hàng hóa & sau bán": ["Hàng hóa", "Trả hàng", "Bảo hành & chăm sóc"],
};
export const reportNames = Object.values(reportFolders).flat();
const every = "Tất cả",
  favourite = "Yêu thích",
  mineFolder = "Đã lưu";

// Reports by folder. A saved report is a built-in one with its own conditions.
export function ReportLibrary({ tab }: { tab: string }) {
  const m = useSales(),
    { layout, change } = useLayout(),
    saved = useSavedFilters();
  const [name, type] = useState(""),
    [place, put] = useState("");
  const items = [
    ...reportNames.map((id) => ({
      id,
      name: id,
      folder: Object.keys(reportFolders).find((f) =>
        reportFolders[f].includes(id),
      )!,
      saved: false,
      active: !m.params.saved && tab === id,
      open: () => m.set({ tab: id, page: "", metric: "", saved: "", by: "" }),
    })),
    ...saved.mine.map((x) => ({
      id: "saved:" + x.name,
      name: x.name,
      folder: x.folder || mineFolder,
      saved: true,
      active: m.params.saved === x.name,
      open: () => m.set({ ...x.query, saved: x.name }, false, true),
    })),
  ];
  const folders = [every, favourite, ...new Set(items.map((x) => x.folder))];
  const folder = folders.includes(m.params.folder) ? m.params.folder : every;
  const shown = items.filter(
    (x) =>
      folder === every ||
      (folder === favourite
        ? layout.stars.includes(x.id)
        : x.folder === folder),
  );
  const star = (id: string) =>
    change((now) => ({
      stars: now.stars.includes(id)
        ? now.stars.filter((x) => x !== id)
        : [...now.stars, id],
    }));
  return (
    <section className="panel sx sx-stack" aria-label="Danh mục báo cáo">
      <div className="sx-line">
        <label>
          Thư mục
          <select
            value={folder}
            onChange={(e) =>
              m.set({ folder: e.target.value === every ? "" : e.target.value })
            }
          >
            {folders.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <details>
          <summary>Lưu báo cáo này</summary>
          <div className="sx-pop panel">
            <input
              aria-label="Tên báo cáo"
              placeholder="Tên báo cáo"
              maxLength={60}
              value={name}
              onChange={(e) => type(e.target.value)}
            />
            <input
              aria-label="Thư mục lưu"
              placeholder={"Thư mục, để trống là " + mineFolder}
              maxLength={40}
              list="sx-report-folders"
              value={place}
              onChange={(e) => put(e.target.value)}
            />
            <datalist id="sx-report-folders">
              {folders.slice(2).map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
            <button
              type="button"
              disabled={!name.trim()}
              onClick={() => {
                const title = name.trim();
                if (saved.save(title, place.trim())) {
                  m.set({ saved: title, folder: "" }, true);
                  type("");
                }
              }}
            >
              Lưu kèm bộ lọc hiện tại
            </button>
          </div>
        </details>
      </div>
      <div className="sx-line sx-reports">
        {shown.map((x) => (
          <span key={x.id} className="sx-report">
            <button type="button" aria-pressed={x.active} onClick={x.open}>
              {x.name}
            </button>
            <button
              type="button"
              aria-pressed={layout.stars.includes(x.id)}
              aria-label={"Yêu thích " + x.name}
              title="Yêu thích"
              onClick={() => star(x.id)}
            >
              <Star
                size={15}
                fill={layout.stars.includes(x.id) ? "currentColor" : "none"}
              />
            </button>
            {x.saved && x.active && (
              <button
                type="button"
                onClick={() => {
                  saved.remove(x.name);
                  if (layout.stars.includes(x.id)) star(x.id);
                  m.set({ saved: "" }, true);
                }}
              >
                Xóa báo cáo đã lưu
              </button>
            )}
          </span>
        ))}
        {!shown.length && (
          <small>
            Chưa có báo cáo ở đây. Bấm ngôi sao cạnh tên báo cáo để thêm vào Yêu
            thích.
          </small>
        )}
      </div>
    </section>
  );
}
