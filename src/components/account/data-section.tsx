// Account type, data download and account deletion.
import type { FullProfile } from "@/lib/profile-data";
import { EXPORT_NOT_INCLUDED } from "@/lib/account-export";
import { DeleteForm } from "./delete-form";

export function DataSection({ p, email }: { p: FullProfile; email: string }) {
  return <div className="acct-rows">
    <div className="acct-row"><div className="acct-row-text"><h3>Account type</h3>
      <p>{p.role === "admin" ? "Admin. You can manage accounts, but you cannot open other people's projects." : "User."}</p></div></div>
    <div className="acct-row"><div className="acct-row-text"><h3>Download your data</h3>
      <p className="acct-hint">One JSON file with your profile, your projects (brief, site, current design and a list of revisions) and the comments you wrote. Only your own data is included. Not included:</p>
      <ul className="acct-list">{EXPORT_NOT_INCLUDED.map((t) => <li key={t}>{t}</li>)}</ul></div>
      <div className="acct-row-act"><a className="btn" href="/account/export" download>Download my data</a></div></div>
    <DeleteForm email={email} />
  </div>;
}
