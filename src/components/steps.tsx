"use client";
// The seven steps of a project.
import Link from "next/link";
import { usePathname } from "next/navigation";
const STEPS = [["building", "Choose building"], ["describe", "Describe needs"], ["site", "Add site"], ["layouts", "Explore layouts"], ["studio", "Refine design"], ["engineering", "Review engineering"], ["export", "Export"]];
export function Steps({ id }: { id: string }) { const path = usePathname(); return <nav aria-label="Design steps" className="steps">{STEPS.map(([slug, name]) => <Link key={slug} href={`/p/${id}/${slug}`} aria-current={path.endsWith(`/${slug}`) ? "step" : undefined}>{name}</Link>)}</nav>; }
