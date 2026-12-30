"use client";
import { useSyncExternalStore, useMemo } from "react";
import {
  boardSchema,
  collect,
  emptyBoard,
  type Notice,
} from "../data/logic/bulletins";
import { usePinned } from "./PersonImage";
import {
  planSchema,
  seeJob,
  initialPlan,
} from "../../modules/teamspace/flow/logic/plan";
import { proposalUpdates } from "../../modules/teamspace/flow/logic/proposals";
import { store } from "../../modules/teamspace/flow/logic/plan-store";

export const newsKey = "vk.suite.board.preview.1";
export const feedEvent = "vk-suite-notices";
const signals = [
  "storage",
  feedEvent,
  "vk-plan-updated",
  "focus",
  "pageshow",
  "portrait-updated",
  "people-view",
  "popstate",
];
let version = Date.now();
function subscribe(cb: () => void) {
  const update = () => {
    version = Math.max(Date.now(), version + 1);
    cb();
  };
  for (const name of signals) window.addEventListener(name, update);
  return () => {
    for (const name of signals) window.removeEventListener(name, update);
  };
}
const snapshot = () => version,
  offline = () => -1;
export function readBoard(key = newsKey) {
  const raw = localStorage.getItem(key);
  return raw === null ? emptyBoard : boardSchema.parse(JSON.parse(raw));
}
export function useSystemFeed(forRole?: string, isolated = false) {
  const pinned = usePinned(),
    v = useSyncExternalStore(subscribe, snapshot, offline);
  const actor = forRole ?? pinned;
  const suffix = isolated ? ".sample" : "",
    boardKey = newsKey + suffix,
    readKey = boardKey + ".read." + (actor || "hr");
  return useMemo(() => {
    const items: Notice[] = [];
    let failed = false;
    const preview =
      v >= 0 &&
      (location.protocol === "file:" ||
        /\.html$/.test(location.pathname) ||
        ["/people", "/workflow", "/home", "/"].includes(location.pathname));
    const today = new Date(v + 25200000).toISOString().slice(0, 10);
    const errors: string[] = [];
    const parse = (key: string) => {
      try {
        return JSON.parse(localStorage.getItem(key) || "null");
      } catch {
        errors.push(key);
        return null;
      }
    };
    const seen = () => {
      const value = JSON.parse(localStorage.getItem(readKey) || "null");
      return new Set<string>(
        Array.isArray(value) ? value.filter((x) => typeof x === "string") : [],
      );
    };
    let board = emptyBoard;
    if (preview) {
      try {
        board = readBoard(boardKey);
      } catch {
        failed = true;
      }
      for (const p of board.posts) {
        const published = p.state === "published";
        if (
          published ||
          (p.state === "pending" && actor === "director") ||
          (p.state === "returned" && actor === "hr")
        )
          items.push({
            key: "news-" + p.version,
            kind: published ? p.kind : "Hệ thống",
            title: published
              ? p.title
              : p.state === "pending"
                ? "Có thông báo cần duyệt"
                : "Thông báo cần sửa",
            day: p.day,
            target: "news",
            code: String(p.id),
            body: published ? p.body : undefined,
          });
      }
      if (!isolated) {
        const data = collect(
          {
            sales: parse("vk.crm.demo.sales.v1"),
            team: actor ? parse("vk.teamspace.preview.1") : null,
            payroll: actor ? parse("vk.pay.period.preview.1") : null,
            hr: actor ? parse("vk.hr.preview.1") : null,
          },
          actor,
          today,
        );
        items.push(...data);
      }
      if (actor) {
        try {
          const raw = localStorage.getItem(store + suffix);
          const plan = raw
            ? planSchema.parse(JSON.parse(raw))
            : initialPlan(today);
          for (const n of proposalUpdates(plan.requests, actor))
            items.push({
              key: "request-" + n.key,
              kind: "Đề xuất",
              title: n.id + " · " + n.label,
              day: n.day,
              code: n.id,
              target: "proposals",
            });
          for (const j of plan.jobs)
            if (
              seeJob(j, actor) &&
              j.owner === actor &&
              j.stage < 3 &&
              j.trail[0]?.by !== actor
            )
              items.push({
                key: "job-" + j.id + "-" + j.trail.length,
                kind: "Công việc",
                title: "Có việc cần thực hiện · " + j.id,
                day: j.trail[0]?.on,
                code: j.id,
                target: "workflow",
              });
        } catch {
          failed = true;
        }
      }
    }
    let read = new Set<string>();
    if (preview) {
      try {
        read = seen();
      } catch {
        failed = true;
      }
    }
    const sorted = items.sort(
      (a, b) =>
        Number(read.has(a.key)) - Number(read.has(b.key)) ||
        (b.day || "").localeCompare(a.day || ""),
    );
    const unread = sorted.filter((x) => !read.has(x.key));
    function mark(keys: string[]) {
      if (!preview) return false;
      try {
        const now = seen();
        for (const k of keys) now.add(k);
        localStorage.setItem(readKey, JSON.stringify([...now]));
        window.dispatchEvent(new Event(feedEvent));
        return true;
      } catch {
        return false;
      }
    }
    return {
      items: sorted,
      unread,
      mark,
      read,
      board,
      boardKey,
      failed: failed || errors.length > 0,
      preview,
    };
  }, [actor, v, isolated, readKey, boardKey, suffix]);
}
export function SystemLine({
  actor,
  isolated = false,
}: {
  actor?: string;
  isolated?: boolean;
}) {
  const feed = useSystemFeed(actor, isolated);
  if (!feed.preview) return null;
  const page =
    location.pathname.endsWith(".html") || location.protocol === "file:"
      ? "people.html"
      : "/people";
  const url = new URLSearchParams({ tab: "notices" });
  if (isolated) url.set("sample", "248");
  if (actor && ["hr", "manager", "accounting", "director"].includes(actor))
    url.set("seat", actor);
  else if (actor && /^[A-Z0-9_][A-Z0-9_-]+$/.test(actor))
    url.set("role", actor);
  return (
    <a
      href={page + "?" + url}
      className="vn-system-line"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        padding: "12px 10px",
        minHeight: 44,
        fontWeight: 600,
        color: "inherit",
        textDecoration: "none",
        borderBottom: "1px solid #839ab849",
      }}
    >
      Thông báo toàn hệ thống <span>{feed.unread.length} mới ›</span>
    </a>
  );
}
