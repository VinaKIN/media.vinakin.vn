import { GoalApp } from "@/modules/goals/GoalApp";
import "./goals.css";
import "./forms.css";
import "./workspace.css";
import "./diagram.css";
import "./map.css";
export const metadata = { title: "Mục tiêu · VinaKIN" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (process.env.CRM_GROUP_MODE === "authenticated")
    return <p role="alert">Chưa bật Mục tiêu cho hệ thống thật.</p>;
  return <GoalApp />;
}
