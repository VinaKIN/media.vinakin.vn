import { PeopleDesk } from "@/modules/teamspace/public";
import "../teamspace.css";
import "./people.css";

export const metadata = { title: "Thông tin nhân sự · VinaKIN" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (process.env.CRM_GROUP_MODE === "authenticated") {
    return (
      <p role="alert" className="ts-blocked">
        Bản thử chưa mở cho phiên nội bộ.
      </p>
    );
  }
  return <PeopleDesk />;
}
