"use client";
// Phone numbers, country and postal address.
import { useActionState } from "react";
import { saveProfile } from "@/lib/profile-actions";
import { COUNTRIES } from "@/model/regions";
import { Message, SelectField, START, TextField, useValues } from "./fields";

const KEYS = ["phone", "phone_alt", "country", "address_line", "city", "region", "postal_code"] as const;
export type Contact = Record<(typeof KEYS)[number], string>;
export function ContactForm({ initial }: { initial: Contact }) {
  const [state, act, busy] = useActionState(saveProfile, START), [v, on] = useValues(initial);
  const dirty = KEYS.some((k) => v[k] !== initial[k]);
  return <form action={act} className="acct-form">
    <p className="acct-hint">Only you can see these details in the app. Every field is optional.</p>
    <div className="acct-two">
      <TextField label="Phone" optional name="phone" type="tel" inputMode="tel" autoComplete="tel" value={v.phone} onChange={on("phone")} maxLength={40} hint="Numbers, spaces and + ( ) - . / only." />
      <TextField label="Second phone" optional name="phone_alt" type="tel" inputMode="tel" autoComplete="tel" value={v.phone_alt} onChange={on("phone_alt")} maxLength={40} />
    </div>
    <SelectField label="Country" name="country" value={v.country} onChange={on("country")} autoComplete="country">
      <option value="">Not given</option>
      {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
    </SelectField>
    <TextField label="Street address" optional name="address_line" value={v.address_line} onChange={on("address_line")} autoComplete="address-line1" maxLength={120} />
    <div className="acct-three">
      <TextField label="Town or city" optional name="city" value={v.city} onChange={on("city")} autoComplete="address-level2" maxLength={120} />
      <TextField label="State or region" optional name="region" value={v.region} onChange={on("region")} autoComplete="address-level1" maxLength={120} />
      <TextField label="Postal code" optional name="postal_code" value={v.postal_code} onChange={on("postal_code")} autoComplete="postal-code" maxLength={120} />
    </div>
    <div className="acct-foot"><Message state={state} busy={busy} /><button className="btn go" disabled={busy || !dirty}>Save contact details</button></div>
  </form>;
}
