// A person's own account: name, email, role and password.
import Link from "next/link";
import { NameForm } from "@/components/account-forms";
import { AppHeader, PageHead } from "@/components/ui";
import { currentProfile, requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Your account" };
export default async function Account() {
  const user = await requireUser(), p = await currentProfile();
  return <><AppHeader admin={p?.role === "admin"} /><main id="main" className="main"><PageHead title="Your account" /><div className="card col" style={{ maxWidth: 520 }}>
    <NameForm name={p?.name ?? ""} /><div className="col tight"><strong>Email</strong><span className="wrap">{user.email}</span></div>
    <div className="col tight"><strong>Account type</strong><span>{p?.role === "admin" ? "Admin. You can manage accounts, but not open other people's projects." : "User"}</span></div>
    <div><Link className="btn" href="/reset">Change password</Link></div></div></main></>;
}
