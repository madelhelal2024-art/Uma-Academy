import { gateway as supabase } from "../scripts/bridge.mjs";
import { postgres } from "./postgres";

// The academy's own PostgreSQL server when DATABASE_URL is set; Supabase otherwise.
export const own = !!process.env.DATABASE_URL;
export const gateway: (action: string, payload?: any) => Promise<any> = own ? postgres : supabase;
