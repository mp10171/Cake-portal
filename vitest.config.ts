import { defineConfig } from "vitest/config";

// Edge Function tests run under Deno: npx deno@2 test supabase/functions
export default defineConfig({ test: { include: ["src/**/*.test.ts", "worker/**/*.test.ts"], environment: "node" } });
