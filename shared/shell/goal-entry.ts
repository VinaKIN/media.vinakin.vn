// Bản mô phỏng phân quyền V5 có danh mục riêng và không xuất goal.html.
export function hasGoalPage(portable: boolean) {
  return !portable || typeof window === "undefined" || !("vkV5" in window);
}
