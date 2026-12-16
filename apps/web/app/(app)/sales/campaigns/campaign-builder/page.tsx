import { redirect } from "next/navigation";

export default function CampaignsPage() {
  redirect("/marketing/campaigns?new=1");
}
