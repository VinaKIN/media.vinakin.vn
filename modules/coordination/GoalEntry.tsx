"use client";
import { useEffect, useState } from "react";
import { oldGoalQuery } from "./logic/workspace";
import { key } from "./logic/model";
import { Review } from "./Review";

// Một số trình duyệt tách bộ nhớ theo từng tệp. Giữ đường đọc sổ cũ tại chỗ.
export function GoalEntry({ portable = false }: { portable?: boolean }) {
  const [local] = useState(() => {
    if (
      !portable ||
      typeof location === "undefined" ||
      location.protocol !== "file:"
    )
      return false;
    try {
      return localStorage.getItem(key) !== null;
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (local) return;
    const target = new URL(
      portable ? "workflow.html" : "/workflow",
      location.href,
    );
    target.search = oldGoalQuery(location.search);
    target.hash = location.hash;
    location.replace(target.href);
  }, [local, portable]);
  if (local) return <Review portable app="goal" />;
  return <p role="status">Đang mở Mục tiêu &amp; KPI trong Workflow…</p>;
}
