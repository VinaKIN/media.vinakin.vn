import { useState } from "react";
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Flag,
  Inbox as Tray,
  MailOpen,
  Megaphone,
  Search,
  Star,
  Users,
  X,
} from "lucide-react";
import { boxes, categories } from "./config";
import {
  accounts,
  inBox,
  searchMail,
  type Location,
  type Message,
} from "./logic/inbox";
import { toggle, type Preferences } from "./logic/preferences";
import { IconButton } from "./ui";

type Props = {
  mail: Message[];
  prefs: Preferences;
  location: Location;
  tab: number;
  query: string;
  changeTab: (i: number) => void;
  clear: () => void;
  change: (
    ids: string[],
    field: "starred" | "unread" | "important",
    value: boolean,
  ) => void;
  read: (message: Message) => void;
};
const icons = [Tray, Bell, Megaphone, Users];
const predicates = [
  ["Trạng thái", ["Tất cả", "Đã đọc", "Chưa đọc"], "unread"],
  ["Gắn sao", ["Tất cả", "Không", "Có"], "starred"],
  ["Quan trọng", ["Tất cả", "Không", "Có"], "important"],
  ["Tệp đính kèm", ["Tất cả", "Không", "Có"], "file"],
] as const;
export function Inbox({
  mail,
  prefs,
  location,
  tab,
  query,
  changeTab,
  change,
  read,
  clear,
}: Props) {
  const [checks, check] = useState<string[]>([]);
  const [filtersOpen, showFilters] = useState(false);
  const [filter, filterBy] = useState([0, 0, 0, 0]);
  const searching = Boolean(query.trim());
  const showTabs = location.box === "inbox" && !searching;
  const pool = searching
    ? searchMail(mail, query)
    : mail.filter((m) => inBox(m, location));
  const filtered = pool
    .filter((m) => !showTabs || m.tab === tab)
    .filter((m) =>
      predicates.every(
        ([, , field], i) =>
          !filter[i] || Boolean(m[field]) === (filter[i] === 2),
      ),
    );
  const ids = filtered.map((m) => m.id);
  const chosen = ids.filter((id) => checks.includes(id));
  const name = accounts.find((a) => a.id === location.account)?.name;
  const heading = searching
    ? "Kết quả tìm kiếm"
    : (location.folder ??
      location.label ??
      boxes[location.box] + (name ? " · " + name : ""));
  return (
    <>
      {showTabs ? (
        <div className="vm-tabs" role="group" aria-label="Phân loại thư">
          {categories.map((label, i) => {
            const Icon = icons[i];
            const count = pool.filter((m) => m.tab === i && m.unread).length;
            return (
              <button
                key={label}
                aria-pressed={i === tab}
                onClick={() => changeTab(i)}
              >
                <Icon />
                {label}
                {count > 0 && i !== tab && <span>{count} thư mới</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="vm-heading">
          <IconButton
            icon={ArrowLeft}
            label="Về tất cả thư đến"
            onClick={clear}
          />
          {searching && <Search />}
          <strong className="vm-cut">{heading}</strong>
        </div>
      )}
      <div className="vm-toolbar">
        <label className="vm-tick">
          <input
            type="checkbox"
            aria-label="Chọn tất cả"
            disabled={!ids.length}
            ref={(element) => {
              if (element)
                element.indeterminate =
                  chosen.length > 0 && chosen.length < ids.length;
            }}
            checked={chosen.length > 0 && chosen.length === ids.length}
            onChange={(e) => check(e.target.checked ? ids : [])}
          />
        </label>
        {!chosen.length && (
          <button
            className="vm-mobile vm-show-filters"
            aria-expanded={filtersOpen}
            onClick={() => showFilters(!filtersOpen)}
          >
            Bộ lọc
            {filter.some(Boolean) && " (" + filter.filter(Boolean).length + ")"}
            <ChevronDown />
          </button>
        )}
        <div
          className="vm-filters"
          data-open={filtersOpen || !!chosen.length}
          data-select={!!chosen.length}
        >
          {chosen.length ? (
            <>
              <strong>Đã chọn {chosen.length}</strong>
              <button
                onClick={() => {
                  change(chosen, "unread", false);
                  check([]);
                }}
              >
                <MailOpen />
                Đánh dấu đã đọc
              </button>
              <button
                onClick={() => {
                  change(chosen, "starred", true);
                  check([]);
                }}
              >
                <Star />
                Thêm dấu sao
              </button>
              <IconButton icon={X} label="Bỏ chọn" onClick={() => check([])} />
            </>
          ) : (
            <>
              {predicates.map(([label, choices], index) => (
                <label
                  className="vm-filter"
                  key={label}
                  data-on={filter[index] > 0}
                >
                  {filter[index] > 0 ? (
                    <>
                      <Check />
                      {label} · {choices[filter[index]]}
                    </>
                  ) : (
                    label
                  )}
                  <ChevronDown />
                  <select
                    aria-label={label}
                    value={filter[index]}
                    onChange={(e) =>
                      filterBy(
                        filter.map((v, i) =>
                          i === index ? Number(e.target.value) : v,
                        ),
                      )
                    }
                  >
                    {choices.map((text, i) => (
                      <option key={text} value={i}>
                        {text}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              {filter.some(Boolean) && (
                <IconButton
                  icon={X}
                  label="Bỏ lọc"
                  onClick={() => filterBy([0, 0, 0, 0])}
                />
              )}
            </>
          )}
        </div>
        <span className="vm-total" aria-live="polite">
          {ids.length ? "1 – " + ids.length + " / " + ids.length : "0 thư"}
        </span>
      </div>
      <div className="vm-letters" aria-label={heading} role="list">
        {filtered.map((m) => {
          const label = prefs.labels.find((l) => l.name === m.label);
          const Doc = m.file?.endsWith(".xlsx") ? FileSpreadsheet : FileText;
          return (
            <div
              key={m.id}
              role="listitem"
              className="vm-letter"
              data-selected={checks.includes(m.id)}
              data-new={m.unread}
            >
              <label className="vm-tick">
                <input
                  aria-label={"Chọn " + m.subject}
                  type="checkbox"
                  checked={checks.includes(m.id)}
                  onChange={() => check(toggle(checks, m.id))}
                />
              </label>
              <IconButton
                className="vm-star"
                label={"Gắn sao · " + m.subject}
                aria-pressed={m.starred}
                icon={Star}
                onClick={() => change([m.id], "starred", !m.starred)}
              />
              <IconButton
                className="vm-flag"
                label={"Quan trọng · " + m.subject}
                aria-pressed={m.important}
                icon={Flag}
                onClick={() => change([m.id], "important", !m.important)}
              />
              <button className="vm-read" onClick={() => read(m)}>
                <span className="vm-sender vm-cut">
                  {m.unread && <i aria-label="Chưa đọc" />}
                  {m.from}
                </span>
                <span className="vm-letter-text">
                  <span className="vm-summary">
                    {label && (
                      <span
                        className="vm-label"
                        style={{ "--tag": label.color } as React.CSSProperties}
                      >
                        {label.name}
                      </span>
                    )}
                    <span className="vm-cut">{m.subject}</span>
                    <span className="vm-excerpt vm-cut">— {m.body}</span>
                  </span>
                  {m.file && (
                    <span className="vm-file">
                      <Doc color={Doc === FileText ? "#d8464d" : "#09895f"} />
                      <span className="vm-cut">{m.file}</span>
                    </span>
                  )}
                </span>
                <span className="vm-time">{m.time}</span>
              </button>
            </div>
          );
        })}
        {!ids.length && (
          <div className="vm-empty">
            <Tray />
            <strong>
              {searching || filter.some(Boolean)
                ? "Không tìm thấy thư phù hợp"
                : "Chưa có thư"}
            </strong>
            <button
              className="vm-text"
              onClick={() => {
                filterBy([0, 0, 0, 0]);
                clear();
              }}
            >
              Về tất cả thư đến
            </button>
          </div>
        )}
      </div>
      <div className="vm-status">
        <span>
          <i />
          {name ?? "2 tài khoản"} · {pool.filter((m) => m.unread).length} chưa
          đọc
        </span>
        <span>Dữ liệu giả định</span>
      </div>
    </>
  );
}
