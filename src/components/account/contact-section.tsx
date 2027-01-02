// Phone numbers and address.
import type { FullProfile } from "@/lib/profile-data";
import { ContactForm } from "./contact-form";

export function ContactSection({ p }: { p: FullProfile }) {
  return <ContactForm initial={{ phone: p.phone, phone_alt: p.phone_alt, country: p.country, address_line: p.address_line, city: p.city, region: p.region, postal_code: p.postal_code }} />;
}
