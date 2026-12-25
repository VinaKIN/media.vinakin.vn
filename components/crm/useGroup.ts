import { csrfHeader } from "../../lib/crm/csrf";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  check,
  command,
  positions,
  snapshot,
  view,
  type Command,
  type View,
  type Position,
} from "../../lib/group/model";
import {
  applyDemo,
  demoKey,
  demoView,
  initialDemo,
  roleKey,
} from "../../lib/group/demo";

function subscribe(f: () => void) {
  window.addEventListener("storage", f);
  window.addEventListener("vk-group", f);
  window.addEventListener("pageshow", f);
  return () => {
    window.removeEventListener("storage", f);
    window.removeEventListener("vk-group", f);
    window.removeEventListener("pageshow", f);
  };
}
function read(key: string) {
  try {
    return (
      key === demoKey ? window.localStorage : window.sessionStorage
    ).getItem(key);
  } catch {
    return undefined;
  }
}
async function serverView() {
  const res = await fetch("/api/group", { cache: "no-store" });
  if (!res.ok) throw Error("denied");
  return view.parse(await res.json());
}

export function useDemoRole(live: boolean, sessionKey = roleKey) {
  const saved = useSyncExternalStore(
    subscribe,
    () => (live ? null : read(sessionKey)),
    () => null,
  );
  return positions.find((p) => p === saved) ?? "director";
}
export function setDemoRole(role: Position) {
  try {
    sessionStorage.setItem(roleKey, role);
    window.dispatchEvent(new Event("vk-group"));
    return true;
  } catch {
    return false;
  }
}
export function useGroup(live: boolean, portal: boolean, sessionKey = roleKey) {
  const [remote, setRemote] = useState<View>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, hold] = useState(false);
  const [reload, tick] = useState(0);
  const sequence = useRef(0);
  const raw = useSyncExternalStore(
    subscribe,
    () => (live ? null : read(demoKey)),
    () => null,
  );
  const demoRole = useDemoRole(live, sessionKey);
  const role = portal ? "dealer" : demoRole;
  useEffect(() => {
    if (portal && !live) {
      try {
        sessionStorage.setItem(sessionKey, "dealer");
        window.dispatchEvent(new Event("vk-group"));
      } catch {}
    }
  }, [portal, live, sessionKey]);
  const local = useMemo(() => {
    if (live) return undefined;
    if (raw === null) return initialDemo();
    try {
      return raw ? snapshot.safeParse(JSON.parse(raw)).data : undefined;
    } catch {
      return undefined;
    }
  }, [raw, live]);
  const current = live ? remote : local ? demoView(local, role) : undefined;
  useEffect(() => {
    if (!live) return;
    let active = true;
    async function sync() {
      if (document.hidden) return;
      const key = ++sequence.current;
      try {
        const state = await serverView();
        if (active && key === sequence.current) {
          setRemote(state);
          setError((old) => (old.startsWith("Chưa có phiên") ? "" : old));
        }
      } catch {
        if (active && key === sequence.current) {
          setRemote(undefined);
          setError(
            "Chưa có phiên hợp lệ hoặc quyền đọc. Không thể tải dữ liệu.",
          );
        }
      }
    }
    if (busy) return;
    const interval = window.setInterval(sync, 30000);
    document.addEventListener("visibilitychange", sync);
    void sync();
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [live, reload, busy]);
  function switchRole(p: Position) {
    if (live || portal) return;
    try {
      sessionStorage.setItem(sessionKey, p);
      window.dispatchEvent(new Event("vk-group"));
      setError("");
      setNotice("");
    } catch {
      setError("Trình duyệt đang chặn lưu dữ liệu.");
    }
  }
  async function send(input: Command, uid?: string) {
    if (!current || busy) return false;
    setNotice("");
    const c = command.safeParse(input);
    if (!c.success) {
      setError("Kiểm tra thông tin và mã tài sản trước khi gửi.");
      return false;
    }
    const problem = check(current, c.data);
    if (problem) {
      setError(problem);
      return false;
    }
    ++sequence.current;
    hold(true);
    try {
      if (live) {
        const res = await fetch(
          input.op === "publish" ? "/api/media" : "/api/group",
          {
            method: "POST",
            headers: { "Content-Type": "application/json", ...csrfHeader() },
            body: JSON.stringify(c.data),
          },
        );
        if (!res.ok) {
          setError(
            res.status === 409
              ? "Thông tin đã thay đổi hoặc địa chỉ bị trùng. Hãy tải lại."
              : "Yêu cầu bị từ chối hoặc cấu hình chưa đầy đủ.",
          );
          if ([401, 403].includes(res.status)) setRemote(undefined);
          return false;
        }
        // The busy -> idle transition refetches the authoritative projection.
      } else if (local && localStorage.getItem(demoKey) === raw) {
        localStorage.setItem(
          demoKey,
          JSON.stringify(
            applyDemo(local, role, c.data, uid ?? crypto.randomUUID()),
          ),
        );
        window.dispatchEvent(new Event("vk-group"));
      } else throw Error("stale");
      setError("");
      setNotice(live ? "Đã cập nhật." : "Đã lưu trên trình duyệt.");
      return true;
    } catch {
      setError(
        live
          ? "Chưa xác định kết quả. Tải lại trước khi thử lại."
          : "Chưa lưu được. Kiểm tra bộ nhớ trình duyệt và tải lại.",
      );
      return false;
    } finally {
      hold(false);
    }
  }
  return {
    current,
    switchRole,
    error:
      !live && !local
        ? "Không đọc được dữ liệu. Đã khóa ghi để bảo vệ dữ liệu."
        : error,
    notice,
    busy,
    send,
    refresh: () => tick((n) => n + 1),
  };
}
