// Supabase client for the browser. Used only to upload files to private storage.
import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "../env";
export const browserDb = () => createBrowserClient(supabaseUrl(), supabaseKey());
