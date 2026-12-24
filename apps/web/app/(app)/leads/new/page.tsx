import { redirect } from "next/navigation";

export default function LegacyLeadPage() {
  redirect("/deals/new");
}
