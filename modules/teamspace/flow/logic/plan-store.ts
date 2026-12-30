import { initialPlan, planSchema, type Plan } from "./plan";
export const store = "vk.workflow.plan.3";
export function load(today: string, key = store) {
  const raw = localStorage.getItem(key);
  return raw === null ? initialPlan(today) : planSchema.parse(JSON.parse(raw));
}
export function storePlan(next: Plan, key = store) {
  localStorage.setItem(key, JSON.stringify(next));
  window.dispatchEvent(new Event("vk-plan-updated"));
}
