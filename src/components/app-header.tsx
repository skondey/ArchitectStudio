// The header on every page outside a project. Server component: it shows the person's picture.
import Link from "next/link";
import { Avatar } from "./avatar";
import { ThemeToggle } from "./theme-toggle";
import { Brand, LogOut } from "./ui";

/** Picture or initials, linking to the account page. */
export const AccountLink = () => <Link href="/account" className="avatar-link" aria-label="Your account"><Avatar size={32} /></Link>;

export const AppHeader = ({ admin = false }: { admin?: boolean }) => <header className="top"><div className="bar"><Brand /><div className="row push">{admin && <Link className="btn quiet" href="/admin">Admin</Link>}<ThemeToggle /><LogOut /><AccountLink /></div></div></header>;
