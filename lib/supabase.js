import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Returns null when the keys are missing, so the site still works with the built-in content.
export const supabase = url && key ? createClient(url, key) : null;
