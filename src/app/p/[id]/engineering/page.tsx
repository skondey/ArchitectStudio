// Step 6: what was checked, what failed and what needs a professional.
import Link from "next/link";
import { COVERAGE, FOUNDATIONS } from "@/checks/coverage";
import { SOURCES } from "@/checks/registry";
import { countryName } from "@/model/regions";
import { runChecks, STATUS_TEXT, type Status } from "@/checks/run";
import { PageHead, StatusChip } from "@/components/ui";
import { loadProject } from "@/lib/projects";
export const metadata = { title: "Review engineering" };
export default async function Engineering({ params }: { params: Promise<{ id: string }> }) {
  const p = await loadProject((await params).id);
  if (!p.model) return <main id="main" className="main"><PageHead title="Review engineering" /><div className="card col"><h2>Choose a layout first</h2><p className="muted">Checks run on your design.</p><div><Link className="btn go" href={`/p/${p.id}/layouts`}>Go to layouts</Link></div></div></main>;
  const { checks, ruleset } = runChecks(p.model, p.brief, p.site), count = (s: Status) => checks.filter((c) => c.status === s).length, sources = SOURCES.filter((s) => s.country === p.site.country), tested = checks.find((c) => c.id === "foundation")!.status !== "needs_input";
  return <main id="main" className="main"><PageHead title="Checks and engineering">Automatic checks cover part of the design. They do not make it safe or legal to build.</PageHead>
    <div className="row" aria-label="Summary of results">{(Object.keys(STATUS_TEXT) as Status[]).map((s) => <StatusChip key={s} status={s} text={`${STATUS_TEXT[s]}: ${count(s)}`} />)}</div>
    {[...new Set(checks.map((c) => c.group))].map((g) => <section key={g} className="card flush" aria-labelledby={g}><h2 id={g}>{g}</h2><div className="scroll" tabIndex={0} role="region" aria-label={`${g} results`}><table style={{ minWidth: 720 }}><thead><tr><th style={{ width: "26%" }}>Check</th><th style={{ width: "13%" }}>Result</th><th style={{ width: "33%" }}>What was found</th><th>Source and limits</th></tr></thead><tbody>{checks.filter((c) => c.group === g).map((c) => <tr key={c.id}><th scope="row">{c.title}</th><td><StatusChip status={c.status} /></td><td>{c.found}</td><td className="muted">{c.source}{c.limits && <><br />{c.limits}</>}</td></tr>)}</tbody></table></div></section>)}
    <section className="col" aria-labelledby="found"><div className="row"><h2 id="found">Foundation options</h2><StatusChip status={tested ? "not_checked" : "needs_input"} text={tested ? "Engineer to choose" : "Insufficient information"} /></div><p className="muted">{tested ? "A ground report is recorded. An engineer must read it and choose." : "No option can be recommended without a ground investigation and an engineer. These are the kinds they may consider."}</p><div className="grid" style={{ "--min": "240px" } as React.CSSProperties}>{FOUNDATIONS.map(([n, a, w]) => <div key={n} className="card col tight"><h3>{n}</h3><p>{a}</p><p className="small muted">{w}</p></div>)}</div></section>
    <section className="card col" aria-labelledby="codes"><h2 id="codes">Rules for {p.site.country ? countryName(p.site.country) : "your country"}</h2>{sources.length ? <ul className="plain col">{sources.map((s) => <li key={s.id}><strong>{s.title}</strong>, {s.edition}. {s.note} <a href={s.url} target="_blank" rel="noreferrer">Source</a> <span className="small muted">(looked up {s.retrieved})</span></li>)}</ul> : <p>{p.site.country ? "No rules for this country are in the app. Nothing here says the design meets local law." : <>Add the country in <Link href={`/p/${p.id}/site`}>Add site</Link> to see which rules apply.</>}</p>}<p className="small muted">Rule set {ruleset}</p></section>
    <section className="card flush" aria-labelledby="cover"><h2 id="cover">What this app covers</h2><div className="scroll" tabIndex={0} role="region" aria-label="Coverage"><table style={{ minWidth: 620 }}><thead><tr><th>Area</th><th>What you get</th><th>Status</th></tr></thead><tbody>{COVERAGE.map(([a, b, c]) => <tr key={a}><th scope="row">{a}</th><td>{b}</td><td>{c}</td></tr>)}</tbody></table></div></section>
    <div><Link className="btn go" href={`/p/${p.id}/export`}>Continue to export</Link></div></main>;
}
