"use client";
import { useEffect, useState } from "react";
import { Frame, waits, type Save } from "./Frame";
import { type Snapshot } from "./logic/model";
import { Workspace } from "./Workspace";
export function GoalApp() {
  const [s, set] = useState<Snapshot>(),
    [err, fail] = useState(""),
    [message, notify] = useState(""),
    [section, tab] = useState("goals"),
    [signed, sign] = useState(true);
  const url = "/goals/data";
  async function request(body?: FormData) {
    const r = await fetch(
      url,
      body
        ? { method: "POST", headers: { "x-goals": "1" }, body }
        : { cache: "no-store" },
    );
    const json = await r.json();
    if (!r.ok) throw Error(json.error || "Không tải được dữ liệu.");
    return json as Snapshot;
  }
  useEffect(() => {
    function sync() {
      tab(new URLSearchParams(location.search).get("page") || "goals");
    }
    window.addEventListener("popstate", sync);
    let mounted = true;
    request()
      .then((data) => {
        if (mounted) {
          set(data);
          sync();
        }
      })
      .catch((e) => {
        if (mounted) fail(e.message);
      });
    return () => {
      mounted = false;
      window.removeEventListener("popstate", sync);
    };
  }, []);
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => notify(""), 4300);
      return () => clearTimeout(id);
    }
  }, [message]);
  function go(k: string) {
    const u = new URL(location.href);
    if (k === "goals") u.searchParams.delete("page");
    else u.searchParams.set("page", k);
    history.pushState(null, "", u);
    tab(k);
  }
  async function user(id: string) {
    if (!id) {
      sign(false);
      return;
    }
    const f = new FormData();
    f.set("profile", id);
    try {
      set(await request(f));
      sign(true);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const save: Save = async (action, files) => {
    const f = new FormData();
    f.set("action", JSON.stringify(action));
    f.set("version", String(s?.version));
    f.set("viewer", s!.user);
    files?.forEach((file, k) => f.append(k, file));
    set(await request(f));
  };
  return (
    <div className="gx">
      {err ? (
        <div role="alert">
          {err} <button onClick={() => location.reload()}>Tải lại</button>
        </div>
      ) : !signed ? (
        <div className="gwaiting">
          <button onClick={() => user("NV01")}>Mở lại phiên mẫu</button>
        </div>
      ) : !s ? (
        <p role="status">Đang tải mục tiêu…</p>
      ) : (
        <Frame
          key={s.user}
          s={s}
          section={section}
          go={go}
          save={save}
          switchTo={user}
          alert={notify}
        >
          {waits[section] ? (
            <div className="gwaiting">
              <h1>{waits[section]}</h1>
              <p>Đang chờ đặc tả</p>
              <button onClick={() => go("goals")}>Về Mục tiêu</button>
            </div>
          ) : (
            <Workspace s={s} save={save} go={go} notify={notify} />
          )}
          {message && (
            <div className="gtoast" role="status">
              {message}
            </div>
          )}
        </Frame>
      )}
    </div>
  );
}
