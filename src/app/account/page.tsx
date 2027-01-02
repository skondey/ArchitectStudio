// A person's own corner: picture, profile, contact details, email and password, preferences, data.
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { AccountNav, SECTIONS, type SectionId } from "@/components/account/nav";
import { ContactSection } from "@/components/account/contact-section";
import { DataSection } from "@/components/account/data-section";
import { PreferencesSection } from "@/components/account/preferences-section";
import { ProfileSection } from "@/components/account/profile-section";
import { SecuritySection } from "@/components/account/security-section";
import { AppHeader } from "@/components/app-header";
import { currentFullProfile } from "@/lib/profile-data";
import { requireUser } from "@/lib/supabase/server";
import "./account.css";

export const metadata = { title: "Your account" };
const isSection = (v: unknown): v is SectionId => SECTIONS.some((s) => s.id === v);
export default async function Account({ searchParams }: { searchParams: Promise<{ section?: string | string[] }> }) {
  const user = await requireUser(), p = await currentFullProfile(), q = (await searchParams).section;
  if (!p) return null;
  const id = isSection(q) ? q : "profile", section = SECTIONS.find((s) => s.id === id)!, email = user.email ?? "";
  return <><AppHeader admin={p.role === "admin"} /><main id="main" className="main acct">
    <div className="acct-top">
      <Link className="acct-back" href="/projects">← Back to the studio</Link>
      <h1 className="acct-title">Your own corner of the studio.</h1>
      <p className="lead">Your profile, contact details and account preferences.</p>
    </div>
    <div className="acct-grid">
      <AccountNav current={id} name={p.name} kind={p.role === "admin" ? "Admin account" : "Personal workspace"} picture={<Avatar size={48} />} />
      <section className="acct-panel" aria-labelledby="acct-heading">
        <header className="acct-panel-head"><h2 id="acct-heading">{section.title}</h2><p>{section.about}</p></header>
        <div className="acct-body">
          {id === "profile" && <ProfileSection p={p} />}
          {id === "contact" && <ContactSection p={p} />}
          {id === "security" && <SecuritySection email={email} pending={user.new_email ?? undefined} />}
          {id === "preferences" && <PreferencesSection p={p} />}
          {id === "data" && <DataSection p={p} email={email} />}
        </div>
      </section>
    </div>
  </main></>;
}
