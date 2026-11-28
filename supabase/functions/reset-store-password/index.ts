// POST (super admin only) { store_id }
// Sets a new random password for the store owner's login and returns it ONCE.
// If the store has no login yet (e.g. created by SQL), one is created and linked.
import { corsHeaders, json } from "../_shared/cors.ts";
import { generatePassword, HttpError, loginIdFor, requireSuperAdmin } from "../_shared/superadmin.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  try {
    const { admin } = await requireSuperAdmin(req);
    const { store_id } = await req.json().catch(() => ({}));
    if (!store_id || typeof store_id !== "string") throw new HttpError(400, "store_id is required");

    const { data: store, error: storeErr } = await admin.from("stores")
      .select("id, slug, name, branch, owner_name, owner_whatsapp, owner_phone").eq("id", store_id).maybeSingle();
    if (storeErr || !store) throw new HttpError(404, "Store not found");

    const password = generatePassword(10);
    const { data: member } = await admin.from("store_members")
      .select("user_id").eq("store_id", store.id).order("created_at").limit(1).maybeSingle();

    let loginId: string;
    if (member) {
      const { data: u, error } = await admin.auth.admin.updateUserById(member.user_id, { password });
      if (error || !u.user) throw new HttpError(400, error?.message ?? "Could not reset password");
      loginId = u.user.email ?? loginIdFor(store.slug);
    } else {
      loginId = loginIdFor(store.slug);
      const { data: created, error } = await admin.auth.admin.createUser({
        email: loginId, password, email_confirm: true,
        user_metadata: { role: "store_owner", store_slug: store.slug, owner_name: store.owner_name },
      });
      if (error || !created.user) throw new HttpError(400, error?.message ?? "Could not create login");
      const { error: linkErr } = await admin.from("store_members").insert({ store_id: store.id, user_id: created.user.id, role: "owner" });
      if (linkErr) {
        await admin.auth.admin.deleteUser(created.user.id);
        throw new HttpError(500, "Could not link login to store");
      }
      await admin.from("stores").update({ owner_email: loginId }).eq("id", store.id);
    }

    return json(req, { store, login_id: loginId, password });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    return json(req, { error: (e as Error).message }, status);
  }
});
