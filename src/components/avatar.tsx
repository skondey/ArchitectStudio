// A person's picture, or their initials when they have none. Not wired into the header yet.
import { initials } from "@/lib/profile-rules";
import { currentFullProfile } from "@/lib/profile-data";
import { currentUser } from "@/lib/supabase/server";

/**
 * Shows the logged-in person's picture, or their initials.
 * The picture comes from /account/avatar, which reads private storage as the person:
 * the app's security policy only lets pages load images from the app itself.
 */
export async function Avatar({ size = 40, className }: { size?: number; className?: string }) {
  const [p, u] = await Promise.all([currentFullProfile(), currentUser()]);
  const who = p?.name.trim() || u?.email || "your account";
  const box = { width: size, height: size, borderRadius: "50%", flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", overflow: "hidden", background: "var(--tint)", color: "var(--tint-ink)", fontWeight: 600, fontSize: Math.max(11, Math.round(size * 0.4)), lineHeight: 1 } as const;
  if (p?.avatar_path) {
    const src = `/account/avatar?v=${encodeURIComponent(p.avatar_path.split("/").pop() ?? "")}`;
    // A plain img: the picture comes from our own private route, so next/image has nothing to optimise.
    // eslint-disable-next-line @next/next/no-img-element
    return <span className={className} style={box}><img src={src} alt={`Profile picture of ${who}`} width={size} height={size} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></span>;
  }
  return <span className={className} style={box} role="img" aria-label={`${who}, no picture, showing initials`}><span aria-hidden="true">{initials(p?.name ?? "", u?.email ?? "")}</span></span>;
}
