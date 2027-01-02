// The public front page. It shows three designs made by the real generator from one fixed sample brief.
import Image from "next/image";
import Link from "next/link";
import { DrawingView } from "@/components/ui";
import { Brand } from "@/components/ui";
import { buildingExtent, floorPlan } from "@/drawings/drawings";
import { contactHref } from "@/lib/contact";
import { sampleBrief, sampleDesigns, sampleProgram } from "@/lib/sample";
import "./landing.css";

export const metadata = { title: "Your ideas. Your space. Room to imagine.", description: "Describe the way you want to live. Compare three different concept designs, then shape the plan with words and your own hands.", robots: { index: true } };

const FEATURES = [
  ["Three different layouts", "From one brief, with room sizes and trade-offs side by side."],
  ["Move, resize and redraw", "Drag rooms and walls, type exact sizes, place doors and windows."],
  ["Change the plan with words", "Ask for an ensuite or a bigger kitchen and preview it before it is saved."],
  ["A plan for every floor", "Each floor has its own drawing, with areas and dimensions shown."],
] as const;

export default function Home() {
  const { alternatives, shortfall } = sampleDesigns(), brief = sampleBrief(), contact = contactHref();
  const plans = alternatives.map((a) => ({ a, plan: floorPlan(a.model, a.model.levels.find((l) => l.index === 0)!.id), extent: buildingExtent(a.model) }));
  const hero = plans[0];
  return <>
    <p className="lp-note">Concept drawings for discussion. Not for construction. Every design needs a professional check.</p>
    <header className="lp-head"><div className="lp-wrap lp-bar"><Brand href="/" />
      <nav aria-label="Main"><a href="#designs">Design possibilities</a><a href="#workspace">The workspace</a><a href={contact}>Contact</a></nav>
      <div className="lp-actions"><Link href="/login" className="lp-link">Log in</Link><Link href="/projects" className="lp-btn primary">Open studio</Link></div></div></header>
    <main id="main">
      <section className="lp-wrap lp-hero" aria-labelledby="hero">
        <div className="lp-copy">
          <p className="lp-eyebrow">Architecture begins with a conversation</p>
          <h1 id="hero">Your ideas.<br />Your space.<br /><em>Room to imagine.</em></h1>
          <p className="lp-lead">Describe the way you want to live. Explore different designs made from your brief, then shape the plan with words, a pencil-like canvas and your own hands.</p>
          <div className="lp-cta"><Link href="/projects" className="lp-btn primary">Step into the studio <span aria-hidden="true">→</span></Link><a href="#designs" className="lp-btn">Explore three designs</a></div>
          <p className="lp-fine">Guided for homeowners. Detailed for professionals.</p>
        </div>
        {hero && <figure className="lp-sheet"><div className="lp-sheet-plan"><DrawingView d={hero.plan} /></div>
          <figcaption><strong>Ground floor plan</strong><span>Graphite drawing, drawn from the sample brief by the same code your project uses.</span></figcaption></figure>}
      </section>
      <section className="lp-wrap lp-features" aria-label="What you can do"><ul>{FEATURES.map(([t, d]) => <li key={t}><strong>{t}</strong><span>{d}</span></li>)}</ul></section>
      <section id="designs" className="lp-wrap lp-designs" aria-labelledby="designs-h">
        <div className="lp-split"><div><p className="lp-eyebrow">One brief. Different answers.</p><h2 id="designs-h">Different ways to call a place your own.</h2></div>
          <p className="lp-muted">Sample brief: {sampleProgram(brief)}. Each design below keeps these rooms. What changes is where they sit and how they connect.</p></div>
        {shortfall && <p className="lp-muted">{shortfall}</p>}
        <div className="lp-cards">{plans.map(({ a, plan, extent }, i) => <article key={a.key} className="lp-card">
          <p className="lp-tag">{String(i + 1).padStart(2, "0")} / Concept</p>
          <div className="lp-card-plan"><DrawingView d={plan} /></div>
          <h3>{a.name}</h3><p className="lp-muted">{a.summary}</p>
          <dl><div><dt>Footprint</dt><dd>{extent.w.toFixed(1)} × {extent.d.toFixed(1)} m</dd></div><div><dt>Rooms people use</dt><dd>{Math.round(a.metrics.netArea)} m²</dd></div><div><dt>Circulation</dt><dd>{Math.round(a.metrics.circulation * 100)}%</dd></div></dl>
          {a.differences.length > 0 && <ul className="lp-diff">{a.differences.slice(0, 2).map((d) => <li key={d}>{d}</li>)}</ul>}
        </article>)}</div>
        <p className="lp-cta"><Link href="/new" className="lp-btn primary">Start your own brief <span aria-hidden="true">→</span></Link></p>
      </section>
      <section id="workspace" className="lp-wrap lp-story" aria-labelledby="story-h">
        <figure><Image src="/inspiration.jpg" width={1400} height={788} sizes="(max-width: 900px) 100vw, 640px" alt="A low stone house with a pitched metal roof, a glazed living space and a planted garden in afternoon light." /><figcaption>Illustrative architectural inspiration. It is not a rendering of the sample plans above.</figcaption></figure>
        <div><p className="lp-eyebrow">More human. Less formula.</p><h2 id="story-h">Design around life, not a long hallway.</h2>
          <p className="lp-muted">Start with how rooms relate: a kitchen that joins the conversation, a private bedroom wing, a welcoming entrance, and daylight where you spend your time.</p>
          <ul className="lp-points"><li><strong>A canvas, not a static picture.</strong><span>Drag rooms, edit dimensions, place openings and see each change on every floor.</span></li>
            <li><strong>Words that change the drawing.</strong><span>Ask for an ensuite or a vanity, see a preview, then keep shaping it yourself.</span></li>
            <li><strong>A workspace that is yours.</strong><span>Profile, contact details, account settings and saved projects.</span></li></ul></div>
      </section>
      <section className="lp-wrap lp-end" aria-labelledby="end-h"><p className="lp-eyebrow">Start with a possibility</p><h2 id="end-h">Make space for your next idea.</h2><p className="lp-muted">Explore a plan you can actually move around.</p><Link href="/projects" className="lp-btn primary">Open ArchitectStudio <span aria-hidden="true">→</span></Link></section>
    </main>
    <footer className="lp-foot"><div className="lp-wrap"><div className="lp-bar"><Brand href="/" /><nav aria-label="Footer"><a href={contact}>Contact</a><Link href="/account">My account</Link><Link href="/notes">Privacy &amp; design notes</Link></nav></div>
      <p className="lp-muted">A starting point for your next building. Concept designs need professional review before anything is built.</p></div></footer>
  </>;
}
