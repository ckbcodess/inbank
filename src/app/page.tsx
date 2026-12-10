import { redirect } from "next/navigation";

export default function RootRoutingPage() {
  // The front door opens on business banking. Personal is reached from the log-in screen's own links, never from here.
  redirect("/login?type=business");
}

