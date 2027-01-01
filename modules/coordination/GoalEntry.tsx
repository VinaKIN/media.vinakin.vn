"use client";
import { Review } from "./Review";

// Dùng chung sổ công việc và mục tiêu, giữ riêng địa chỉ và điều hướng Goal.
export function GoalEntry({ portable = false }: { portable?: boolean }) {
  return <Review portable={portable} app="goal" />;
}
