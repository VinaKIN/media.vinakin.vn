"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChartNoAxesCombined,
  Settings2,
  Target,
  ListChecks,
} from "lucide-react";
import type { Save } from "./Frame";
import type { Snapshot } from "./logic/model";
import { Workspace } from "./Workspace";
import { InPortableStudio } from "./studioLinks";
import { browserGoals, nextGoals } from "./studioStore";
import { waits } from "./waiting";

export function StudioGoals({
  portable,
  director,
  home,
}: {
  portable: boolean;
  director: boolean;
  home: string;
}) {
  const [data, set] = useState<Snapshot>(),
    [error, fail] = useState(""),
    [notice, notify] = useState("");
  const [section, select] = useState(
    () => new URL(location.href).searchParams.get("page") || "goals",
  );
  const actor = director ? "NV01" : "NV02";
  useEffect(() => {
    let alive = true;
    const load = portable ? browserGoals(actor) : nextGoals();
    load
      .then((snapshot) => {
        if (alive) set(snapshot);
      })
      .catch(() => {
        if (alive)
          fail(
            "Không mở được dữ liệu mục tiêu. Kiểm tra quyền lưu và tải lại trang.",
          );
      });
    return () => {
      alive = false;
    };
  }, [portable, actor]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(""), 4500);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  function go(id: string) {
    const url = new URL(location.href);
    if (id === "goals") url.searchParams.delete("page");
    else url.searchParams.set("page", id);
    history.replaceState(history.state, "", url);
    select(id);
  }
  const save: Save = async (action, files) => {
    if (!data) throw Error("Chưa có dữ liệu.");
    const update = { action, files, version: data.version };
    set(
      await (portable
        ? browserGoals(actor, update)
        : nextGoals(data.user, update)),
    );
  };
  const tab = (id: string, label: string, I: typeof Target) => (
    <button aria-pressed={section === id} onClick={() => go(id)}>
      <I />
      {label}
    </button>
  );
  return (
    <InPortableStudio.Provider value={portable}>
      <section slot="goals" aria-label="Mục tiêu và KPI" className="gx gstudio">
        <nav className="gstabs" aria-label="Chức năng mục tiêu">
          {tab("goals", "Mục tiêu", Target)}
          <a
            href={home + "?tab=goals" + (director ? "&role=director" : "")}
            title="Mở bảng KPI công việc hiện có"
          >
            <ListChecks />
            KPI công việc
          </a>
          {tab("reports", "Báo cáo", ChartNoAxesCombined)}
          {tab("settings", "Thiết lập mục tiêu", Settings2)}
          <small
            title={
              portable
                ? "Dữ liệu chỉ lưu trên trình duyệt này"
                : "Dữ liệu mẫu trên máy chủ cục bộ"
            }
          >
            Dữ liệu mẫu{portable ? " · Trình duyệt" : ""}
          </small>
        </nav>
        <div className="gmain">
          {error ? (
            <div className="gwaiting" role="alert">
              {error}
              <button onClick={() => location.reload()}>Tải lại</button>
            </div>
          ) : !data ? (
            <p role="status">Đang tải mục tiêu…</p>
          ) : (
            <>
              <div className="gsurface" hidden={!!waits[section]}>
                <Workspace s={data} go={go} save={save} notify={notify} />
              </div>
              {waits[section] && (
                <div className="gwaiting">
                  <h1>{waits[section]}</h1>
                  <p>Đang chờ đặc tả</p>
                  <button onClick={() => go("goals")}>
                    <ArrowLeft />
                    Về Mục tiêu
                  </button>
                </div>
              )}
              {notice && (
                <div className="gtoast" role="status">
                  {notice}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </InPortableStudio.Provider>
  );
}
