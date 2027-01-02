// Small shared pieces: brand, headers, status chips and drawings.
import Link from "next/link";
import { STATUS_TEXT, type Status } from "@/checks/run";
import type { Drawing, Layer, Shape, Tone } from "@/drawings/shapes";
import { logOut } from "@/lib/auth-actions";

export const Brand = ({ href = "/projects" }: { href?: string }) => (
  <Link href={href} className="brand"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28"><path d="M4 24 14 4l10 20M8.5 17h11" fill="none" stroke="var(--olive)" strokeWidth="2.4" strokeLinecap="square" strokeLinejoin="miter" /></svg><span>Architect<b>Studio</b></span></Link>
);
export const StatusChip = ({ status, text }: { status: Status; text?: string }) => <span className={`chip ${status}`}>{text ?? STATUS_TEXT[status]}</span>;
export const LogOut = () => <form action={logOut}><button className="btn">Log out</button></form>;
export const PageHead = ({ title, children }: { title: string; children?: React.ReactNode }) => <div className="col tight"><h1>{title}</h1>{children && <p className="lead">{children}</p>}</div>;

const fill = (t: Tone) => (t === "none" ? "none" : `var(--d-${t})`);
const n = (v: number) => Math.round(v * 1000) / 1000;
function ShapeView({ s, onPick }: { s: Shape; onPick?: (id: string) => void }) {
  const line = (stroke?: Tone, sw = 0.05, dash = false) => (stroke ? { stroke: fill(stroke), strokeWidth: sw, ...(dash ? { strokeDasharray: `${sw * 8} ${sw * 5}` } : {}) } : {});
  switch (s.t) {
    case "rect": return <rect x={n(s.x)} y={n(s.y)} width={n(s.w)} height={n(s.h)} fill={s.paint ?? fill(s.fill)} {...line(s.stroke, s.sw, s.dash)} pointerEvents={s.fill === "none" || s.through ? "none" : undefined} {...(s.id && onPick ? { "data-room": s.id, onClick: () => onPick(s.id!) } : {})} />;
    case "line": return <line x1={n(s.x1)} y1={n(s.y1)} x2={n(s.x2)} y2={n(s.y2)} {...line(s.stroke, s.sw, s.dash)} pointerEvents="none" />;
    case "poly": return <polygon points={s.pts.map(([x, y]) => `${n(x)},${n(y)}`).join(" ")} fill={s.paint ?? fill(s.fill)} {...line(s.stroke, s.sw)} />;
    case "path": return <path d={s.lines.map((l) => `M${l.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}${s.closed ? "Z" : ""}`).join("")} fill={s.paint ?? "none"} {...(s.ink ? { stroke: s.ink, strokeWidth: s.sw } : {})} pointerEvents="none" />;
    case "arc": {
      const p = (a: number) => `${n(s.cx + s.r * Math.cos((a * Math.PI) / 180))} ${n(s.cy + s.r * Math.sin((a * Math.PI) / 180))}`;
      return <path d={`M${p(s.from)}A${n(s.r)} ${n(s.r)} 0 0 ${s.to > s.from ? 1 : 0} ${p(s.to)}`} fill="none" {...line(s.stroke, s.sw)} pointerEvents="none" />;
    }
    case "text": return <text x={n(s.x)} y={n(s.y)} fontSize={n(s.size)} fontWeight={s.bold ? 600 : 400} textAnchor={s.anchor} fill={fill(s.tone ?? "ink")} pointerEvents="none" transform={s.rotate ? `rotate(-90 ${n(s.x)} ${n(s.y)})` : undefined}>{s.text}</text>;
  }
}
/** Shows a drawing as SVG. Screen readers get its description; lists nearby hold the details. */
export function DrawingView({ d, onPick, style, hidden, layersOff, children }: { d: Drawing; /** Groups of marks to leave out on screen. */ layersOff?: Layer[]; onPick?: (id: string) => void; style?: React.CSSProperties; hidden?: boolean; /** Editing handles drawn on top, in the drawing's own metres. */ children?: React.ReactNode }) {
  return <svg className="drawing" style={style} viewBox={`${n(d.x)} ${n(d.y)} ${n(d.w)} ${n(d.h)}`} {...(hidden ? { "aria-hidden": true } : { role: "img", "aria-label": d.alt })}>{d.shapes.map((s, i) => (layersOff?.length && "layer" in s && s.layer && layersOff.includes(s.layer) ? null : <ShapeView key={i} s={s} onPick={onPick} />))}{children}</svg>;
}
/** One time format for everyone, so the server and browser agree. */
export const when = (iso: string) => `${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(iso))} UTC`;
