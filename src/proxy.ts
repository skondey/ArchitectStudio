// Runs before each page: keeps the login session fresh and sends visitors who
// are not logged in to the login page. Pages and the database check again.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseKey, supabaseUrl } from "./lib/env";

// The front page and the notes page are public. The matcher already skips static files.
const OPEN = ["/", "/notes", "/login", "/signup", "/forgot", "/verify", "/auth/confirm"];
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const client = createServerClient(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  const { data } = await client.auth.getUser();
  const path = request.nextUrl.pathname;
  if (!data.user && !OPEN.includes(path)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login"; url.search = `?next=${encodeURIComponent(path)}`;
    const to = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) to.cookies.set(c);
    return to;
  }
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|inspiration.jpg).*)"] };
