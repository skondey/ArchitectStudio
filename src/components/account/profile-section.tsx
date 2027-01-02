// Picture, name, profession and company.
import type { FullProfile } from "@/lib/profile-data";
import { Avatar } from "../avatar";
import { AvatarForm } from "./avatar-form";
import { ProfileForm } from "./profile-form";

export function ProfileSection({ p }: { p: FullProfile }) {
  return <>
    <AvatarForm picture={<Avatar size={84} />} hasPicture={Boolean(p.avatar_path)} />
    <ProfileForm initial={{ name: p.name, profession: p.profession, company: p.company }} />
  </>;
}
