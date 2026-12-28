// Shown for wrong addresses and for projects the user may not open.
import Link from "next/link";
export default function NotFound() { return <main id="main" className="auth"><div className="card col"><h1 style={{ fontSize: 28 }}>Page not found</h1><p className="muted">It may have been deleted, or it may not be shared with your account.</p><Link className="btn go" href="/projects">Go to your projects</Link></div></main>; }
