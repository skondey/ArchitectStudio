// Where the "Contact" links go. Set NEXT_PUBLIC_CONTACT_EMAIL to show a real address;
// without it the link leads to the notes page, which says so instead of inventing one.
export const contactEmail = () => process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null;
export const contactHref = () => { const e = contactEmail(); return e ? `mailto:${e}` : "/notes#contact"; };
