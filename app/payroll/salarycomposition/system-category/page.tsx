import { redirect } from "next/navigation";

export default function Page() {
  redirect("/payroll?tab=components&catalog=system");
}
