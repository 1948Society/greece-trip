import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error(
    "Missing Supabase env vars. Create .env.local with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then restart the dev server."
  );
}

export const supabase = createClient(url, key);

// Helper: get or create the single trip row. We use a single shared trip for now.
// Later you can replace this with URL-based trip IDs to support multiple trips.
export async function getOrCreateTrip(name = "Greece 2026") {
  // Try to fetch the first trip
  const { data: existing, error: fetchErr } = await supabase
    .from("trips")
    .select("*")
    .order("created_at", { ascending: true })
    .limit(1);

  if (fetchErr) {
    console.error("Error fetching trip:", fetchErr);
    return null;
  }
  if (existing && existing.length > 0) return existing[0];

  // Otherwise create one
  const { data: created, error: createErr } = await supabase
    .from("trips")
    .insert({ name })
    .select()
    .single();

  if (createErr) {
    console.error("Error creating trip:", createErr);
    return null;
  }
  return created;
}
