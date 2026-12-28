"use client";
// Shown when a page fails to load. Saved work is not affected.
export default function ErrorPage({ reset }: { reset: () => void }) { return <main id="main" className="auth"><div className="card col"><h1 style={{ fontSize: 28 }}>This page did not load</h1><p className="muted">Work that was already saved is safe. Please try again.</p><button className="btn go" onClick={reset}>Try again</button></div></main>; }
