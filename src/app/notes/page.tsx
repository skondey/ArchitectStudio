// Plain-language notes on what the app does with information and what its drawings are.
import Link from "next/link";
import { Brand } from "@/components/ui";
import { contactEmail } from "@/lib/contact";
import "../landing.css";

export const metadata = { title: "Privacy and design notes", robots: { index: true } };

export default function Notes() {
  const email = contactEmail();
  return <>
    <header className="lp-head"><div className="lp-wrap lp-bar"><Brand href="/" /><div className="lp-actions"><Link href="/projects" className="lp-btn primary">Open studio</Link></div></div></header>
    <main id="main" className="lp-wrap lp-notes">
      <h1>Privacy and design notes</h1>
      <p className="lp-lead">What ArchitectStudio does with what you give it, and what its drawings are and are not. This page explains how the app works. It is not a legal privacy policy.</p>

      <h2>What the drawings are</h2>
      <ul>
        <li>Every plan, elevation and section is a concept drawing for discussion. None is for construction, permits or pricing.</li>
        <li>Foundation, soil, plumbing, electrical, structure, fire and ventilation sheets are concept layouts for a qualified engineer to review.</li>
        <li>The app never invents soil values. Until you enter a soil report or test result, ground sheets show placeholders and say so.</li>
        <li>The photograph on the front page is illustrative inspiration. It is not a rendering of any plan in the app.</li>
        <li>Three designs come from one brief and are arranged differently. When fewer than three different plans meet your brief, the app says so and explains why.</li>
      </ul>

      <h2>What is stored</h2>
      <ul>
        <li>Your account: name, email address and the optional profile details you choose to add, such as a picture, phone number, profession and address.</li>
        <li>Your projects: briefs, site details, designs, saved revisions and comments.</li>
        <li>Files you upload, such as a soil report. Only you and people you share a project with can open them.</li>
        <li>Each person sees only their own projects, plus projects shared with them. Admins can manage accounts. They do not read your projects.</li>
      </ul>

      <h2>AI and email</h2>
      <ul>
        <li>When an AI key is set up on the server, the text of your brief and your change requests are sent to Anthropic&apos;s Claude to interpret them. Without a key, a built-in simpler parser is used and nothing leaves the server. The interface says when it is in demo mode.</li>
        <li>Sign-up codes and password resets are sent by email. Your address is not used for anything else.</li>
      </ul>

      <h2>Your data</h2>
      <ul>
        <li>On the <Link href="/account">account page</Link> you can change your details, download a copy of your data, and delete your account with its projects.</li>
      </ul>

      <h2 id="contact">Contact</h2>
      <p>{email ? <>Write to <a href={`mailto:${email}`}>{email}</a>.</> : "No contact address has been set up for this copy of the app yet. The person who runs it can add one with the NEXT_PUBLIC_CONTACT_EMAIL setting."}</p>
    </main>
    <footer className="lp-foot"><div className="lp-wrap"><div className="lp-bar"><Brand href="/" /><nav aria-label="Footer"><Link href="/">Home</Link><Link href="/account">My account</Link></nav></div></div></footer>
  </>;
}
