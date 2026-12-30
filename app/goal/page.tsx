import { Review } from "@/modules/coordination/Review";
import "./review.css";
export const metadata = { title: "Goal · VinaKIN" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (process.env.CRM_GROUP_MODE === "authenticated")
    return <p role="alert">Bản thử chưa mở cho phiên nội bộ.</p>;
  return <Review app="goal" />;
}
