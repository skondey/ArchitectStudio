// Email address and password.
import { EmailForm } from "./email-form";
import { PasswordForm } from "./password-form";

export function SecuritySection({ email, pending }: { email: string; pending?: string }) {
  return <div className="acct-rows"><EmailForm email={email} pending={pending} /><PasswordForm /></div>;
}
