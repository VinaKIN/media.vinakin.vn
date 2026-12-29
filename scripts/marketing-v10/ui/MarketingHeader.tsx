import { Bell, CircleHelp, Grid3X3, Menu } from "lucide-react";
import { HeaderTools, SuiteBrand } from "../../../components/crm/SuiteHeader";
import { LauncherMenu } from "../../../components/crm/Launcher";

type Props = {
  page: string;
  seat: string;
  initials: string;
  light: boolean;
  toggle: () => void;
  mobile: boolean;
  menu: () => void;
  alerts: number;
  settings: boolean;
  open: (pane: "search" | "alerts" | "account" | "guide" | "apps") => void;
  navigate: (page: "Cài đặt") => void;
  create?: () => void;
  present?: () => void;
};

export function MarketingHeader({
  page,
  seat,
  initials,
  light,
  toggle,
  mobile,
  menu,
  alerts,
  settings,
  open,
  navigate,
  create,
  present,
}: Props) {
  return (
    <>
      <header className="vn-head">
        <SuiteBrand href="home.html">
          <h1>{page}</h1>
          <button
            type="button"
            className="vn-nav compactOnly"
            aria-label="Mở menu"
            aria-controls="marketing-nav"
            aria-expanded={mobile}
            onClick={menu}
          >
            <Menu size={18} />
          </button>
        </SuiteBrand>
        <HeaderTools
          light={light}
          toggle={toggle}
          search={{ label: "Tìm kiếm", run: () => open("search") }}
          present={present && { label: "Trình bày", run: present }}
          create={create && { label: "Tạo Lead", run: create }}
          settings={
            settings
              ? { label: "Cài đặt", run: () => navigate("Cài đặt") }
              : undefined
          }
          bell={
            <>
              <button
                className="vn-bell"
                aria-label={
                  alerts ? "Thông báo, " + alerts + " mục" : "Thông báo"
                }
                title="Thông báo"
                onClick={() => open("alerts")}
              >
                <Bell size={19} />
                {alerts > 0 && <em>{alerts > 99 ? "99+" : alerts}</em>}
              </button>
              <button
                aria-label="Trợ giúp"
                title="Trợ giúp"
                onClick={() => open("guide")}
              >
                <CircleHelp size={19} />
              </button>
            </>
          }
          account={
            <button
              className="vn-account"
              title={seat}
              aria-label={"Đổi vai trò · " + seat}
              onClick={() => open("account")}
            >
              {initials}
            </button>
          }
          extras={
            <>
              <button onClick={() => open("apps")}>
                <Grid3X3 size={18} />
                Các mục Marketing
              </button>
              <button onClick={() => open("guide")}>
                <CircleHelp size={18} />
                Hướng dẫn
              </button>
            </>
          }
        />
      </header>
      <LauncherMenu portable marketing marketingV10 light={light} showDock={false} />
    </>
  );
}
