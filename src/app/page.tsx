// The front door goes straight to the user's projects.
import { redirect } from "next/navigation";
export default function Home() { redirect("/projects"); }
