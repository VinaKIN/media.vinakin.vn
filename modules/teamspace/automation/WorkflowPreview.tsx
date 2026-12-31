"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { BoardLayout } from "../../../shared/ui/BoardLayout";
import {
  Grid3X3,
  Search,
  CircleHelp,
  Bell,
  BellRing,
  Settings,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  X,
  Check,
  CircleCheck,
  Play,
  Plus,
  Settings2,
  History,
  Network,
  Folder,
  FolderPlus,
  Layers,
  UserMinus,
  UserPlus,
  ArrowUpRight,
  CalendarDays,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Lightbulb,
  LayoutGrid,
  LayoutDashboard,
  Target,
  Boxes,
  Workflow,
  Fingerprint,
  BriefcaseBusiness,
  Megaphone,
  Webhook,
  ListChecks,
  FileCheck2,
  MessageCircle,
  Clock3,
  Send,
  ShieldCheck,
  ShieldAlert,
  Inbox,
  Activity,
  CircleAlert,
  CirclePause,
  Cable,
  PanelLeftOpen,
  PanelLeftClose,
  GitBranch,
  RotateCcw,
  Pencil,
  Copy,
  Pause,
  Trash2,
  GripVertical,
  Maximize2,
  Minus,
  FileText,
  Zap,
  Ellipsis,
  Download,
  Upload,
  Columns3,
  SlidersHorizontal,
  FilePlus2,
  Users,
  SendHorizontal,
  BookOpen,
  Menu,
  BellOff,
  ClipboardList,
  BadgeCheck,
  FileSpreadsheet,
  MessagesSquare,
  ArrowDownUp,
  FolderKanban,
  PencilLine,
  Flag,
  Info,
  CheckCheck,
  ChevronDown,
  Monitor,
  FlaskConical,
} from "lucide-react";
import { Teamspace } from "../Teamspace";
import { ProcessBoard } from "../process/ProcessBoard";
import { LauncherMenu } from "../../../components/crm/Launcher";
import { useTheme } from "../../../components/crm/Appearance";
import {
  HeaderPanel,
  HeaderTools,
  SuiteBrand,
} from "../../../components/crm/SuiteHeader";
import { mountRoom } from "./room";
import { StudioGoals } from "../../goals/StudioGoals";
import { WorkflowSections } from "../../coordination/WorkflowSections";
import { actorFor } from "../../coordination/logic/workspace";

const glyphs = {
  Grid3X3,
  Search,
  CircleHelp,
  Bell,
  BellRing,
  Settings,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  X,
  Check,
  CircleCheck,
  Play,
  Plus,
  Settings2,
  History,
  Network,
  Folder,
  FolderPlus,
  Layers,
  UserMinus,
  UserPlus,
  ArrowUpRight,
  CalendarDays,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Lightbulb,
  LayoutGrid,
  LayoutDashboard,
  Target,
  Boxes,
  Workflow,
  Fingerprint,
  BriefcaseBusiness,
  Megaphone,
  Webhook,
  ListChecks,
  FileCheck2,
  MessageCircle,
  Clock3,
  Send,
  ShieldCheck,
  ShieldAlert,
  Inbox,
  Activity,
  CircleAlert,
  CirclePause,
  Cable,
  PanelLeftOpen,
  PanelLeftClose,
  GitBranch,
  RotateCcw,
  Pencil,
  Copy,
  Pause,
  Trash2,
  GripVertical,
  Maximize2,
  Minus,
  FileText,
  Zap,
  Ellipsis,
  Download,
  Upload,
  Columns3,
  SlidersHorizontal,
  FilePlus2,
  Users,
  SendHorizontal,
  BookOpen,
  Menu,
  BellOff,
  ClipboardList,
  BadgeCheck,
  FileSpreadsheet,
  MessagesSquare,
  ArrowDownUp,
  FolderKanban,
  PencilLine,
  Flag,
  Info,
  CheckCheck,
  ChevronDown,
  Monitor,
  FlaskConical,
};
const APP_NAME = "Workflow";
function subscribe(change: () => void) {
  window.addEventListener("ts-view", change);
  window.addEventListener("vk-pair", change);
  window.addEventListener("popstate", change);
  return () => {
    window.removeEventListener("ts-view", change);
    window.removeEventListener("vk-pair", change);
    window.removeEventListener("popstate", change);
  };
}
function getMode() {
  const q = new URLSearchParams(location.search);
  if (q.get("studio") === "map" && ["manager", "director"].includes(q.get("role") ?? "manager")) return "process";
  if (q.get("studio") === "goals")
    return q.get("role") === "director" ? "director" : "manager";
  if (
    q.has("classic") ||
    q.has("unit") ||
    q.has("view") ||
    q.has("q") ||
    q.has("period") ||
    q.has("quick") ||
    (q.has("tab") && q.get("tab") !== "automation") ||
    (q.has("role") &&
      q.get("role") !== "manager" &&
      q.get("role") !== "director")
  )
    return "operations";
  if (q.get("role") === "director") return "director";
  return "manager";
}
export function WorkflowPreview({ portable = false }: { portable?: boolean }) {
  const mode = useSyncExternalStore(subscribe, getMode, () => "loading");
  if (mode === "loading")
    return (
      <p role="status" className="ts-blocked">
        Đang mở Workflow…
      </p>
    );
  if (mode === "process") return <ProcessBoard portable={portable} />;
  if (mode === "operations")
    return (
      <div className="workflow-operations">
        <Teamspace app="workflow" portable={portable}
          sections={role=><WorkflowSections active="work" actor={actorFor(role)} portable={portable}/>} />
      </div>
    );
  return <Room key={mode} actor={mode} portable={portable} />;
}
type StudioPanel = {id:string;title:string;width:number;html:string};
type StudioView = {container:HTMLElement; panels:StudioPanel[]};

function Room({ actor, portable }: { actor: string; portable: boolean }) {
  const [light, toggle] = useTheme(),
    [notice, count] = useState(0),
    [goals, showGoals] = useState(false);
  const [board, display] = useState<StudioView | null>(null);
  const host = useRef<HTMLDivElement>(null),
    controls = useRef<ReturnType<typeof mountRoom> | null>(null);
  const home = portable ? "workflow.html" : "/workflow";
  const open = (key: string) => controls.current?.open(key);
  useEffect(() => {
    if (!host.current) return;
    const api = mountRoom(host.current, home, actor, count, showGoals,
      (container:HTMLElement|null,panels:StudioPanel[]) => display(container ? {container,panels} : null));
    controls.current = api;
    return () => {
      api.dispose();
      controls.current = null;
    };
  }, [actor, home]);
  return (
    <div className={"wa-shell " + (light ? "light" : "wa-dark")}>
      <div className={"shell ts wa-header" + (light ? " light" : "")}>
        <LauncherMenu suite="workflow" portable={portable} light={light} />
        <header className="ts-head vn-head">
          <SuiteBrand href={home}>
            <span>{APP_NAME}</span>
          </SuiteBrand>
          <WorkflowSections active="studio" actor={actorFor(actor)} portable={portable}/>
          <HeaderTools
            light={light}
            toggle={toggle}
            search={{
              label: "Tìm luồng, mã phiếu…",
              run: () => open("search"),
            }}
            create={
              actor === "manager"
                ? { label: "Thêm luồng", run: () => open("new") }
                : undefined
            }
            settings={{
              label: "Thiết lập Workflow",
              run: () => open("go:settings"),
            }}
            center={portable ? "settings.html" : "/settings"}
            bell={
              <HeaderPanel title="Thông báo Workflow" count={notice}>
                <button onClick={() => open("alerts")}>
                  Xem thông báo ({notice})
                </button>
              </HeaderPanel>
            }
            account={
              <HeaderPanel
                title="Tài khoản"
                account={actor === "manager" ? "QL" : "GĐ"}
              >
                <p>Chỉ dùng dữ liệu giả trên trình duyệt</p>
              </HeaderPanel>
            }
            extras={
              <>
                <button onClick={() => open("help")}>Hướng dẫn Workflow</button>
                <button onClick={() => open("alerts")}>Thông báo</button>
              </>
            }
          />
        </header>
      </div>
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        style={{ position: "absolute" }}
      >
        {Object.entries(glyphs).map(([key, Icon]) => (
          <symbol key={key} id={"aw-" + key} viewBox="0 0 24 24">
            <Icon width="24" height="24" strokeWidth={1.85} />
          </symbol>
        ))}
      </svg>
      {board && createPortal(
        <BoardLayout board="automation.overview" user={actor} admin={actor==="manager"}
          title="Tổng quan tự động hóa"
          cards={board.panels.map(({html,...panel})=>({...panel,
            content:<div className="studio-panel" dangerouslySetInnerHTML={{__html:html}}/>
          }))}/>,
        board.container
      )}
      <div className="wa-surface" ref={host}>
        {goals && (
          <StudioGoals
            home={home}
            portable={portable}
            director={actor === "director"}
          />
        )}
      </div>
    </div>
  );
}
