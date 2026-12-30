import { GoalEntry } from "@/modules/coordination/GoalEntry";
import "./review.css";
export const metadata = { title: "Workflow · Mục tiêu & KPI · VinaKIN" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (process.env.CRM_GROUP_MODE === "authenticated")
    return <p role="alert">Bản thử chưa mở cho phiên nội bộ.</p>;
  return <GoalEntry />;
}
