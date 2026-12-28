// Public settings. Secret settings are read only in server files.
const must = (name: string, v: string | undefined) => { if (!v) throw new Error(`${name} is missing. Run "npm run setup" or see .env.example.`); return v; };
export const supabaseUrl = () => must("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabaseKey = () => must("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
