import {
  UserRound,
  Users,
  IdCard,
  Folder,
  Clock,
  Wallet,
  Monitor,
  Settings,
  LogOut,
} from "lucide-react";
import { usePinned, pinPerson } from "../../../shared/ui/PersonImage";
import { useDesk } from "./Desk";

export function PeopleLinks() {
  const { params, rows, editor, go, open, link, demo } = useDesk();
  const pinned = usePinned();
  const current =
    rows.find((r) => r.active && r.id === (params.get("seat") || pinned)) ||
    rows.find((r) => r.active);
  const shared = !demo && !params.has("sample");
  const person = current?.id || "";
  const preview = link("people").endsWith(".html");
  return (
    <div
      className="nm-links"
      onClick={(e) => {
        if ((e.target as Element).closest("button,a"))
          e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
      }}
    >
      {current && (
        <small>
          {current.name} · {person} · Mẫu
        </small>
      )}
      <button onClick={() => go({ tab: "personal", person })}>
        <UserRound size={16} />
        Hồ sơ cá nhân
      </button>
      {person && (
        <button onClick={() => go({ tab: "list", quick: person })}>
          <IdCard size={16} />
          Liên hệ và quản lý
        </button>
      )}
      <button onClick={() => go({ tab: "groups", mine: "1", person })}>
        <Users size={16} />
        Nhóm của tôi
      </button>
      {person && (
        <button
          onClick={() => {
            go({ tab: "list" });
            open(person, 4);
          }}
        >
          <Folder size={16} />
          Giấy tờ của tôi
        </button>
      )}
      {shared && (
        <a href={link("hr") + "#punch"}>
          <Clock size={16} />
          Chấm công
        </a>
      )}
      {shared && person && (
        <a
          href={
            link("payroll") +
            "?tab=list&role=" +
            encodeURIComponent(person) +
            "&self=" +
            encodeURIComponent(person)
          }
        >
          <Wallet size={16} />
          Phiếu lương của tôi
        </a>
      )}
      <a href={link("home") + "#suite-account"}>
        <Monitor size={16} />
        Tài khoản và thiết bị
      </a>
      <a href={link("home") + "#suite-settings"}>
        <Settings size={16} />
        Thiết lập cá nhân
      </a>
      {editor && preview && (
        <a
          href={
            "people.html?tab=groups&role=operations" +
            (params.has("sample") ? "&sample=" + params.get("sample") : "")
          }
          target="_blank"
          rel="noreferrer"
        >
          <Users size={16} />
          Xem thử vai trò Vận hành
        </a>
      )}
      {preview && (
        <a href="vinakin-id.html" onClick={() => pinPerson("")}>
          <LogOut size={16} />
          Thoát bản thử
        </a>
      )}
    </div>
  );
}
