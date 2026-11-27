import { useCallback, useEffect, useState } from "react";
import type { StoreProps } from "./AdminApp";
import type { Category } from "../../lib/types";
import { errMsg, supabase } from "../../lib/supabase";
import { useToast } from "../../components/Toast";

export default function CategoriesTab({ store }: StoreProps) {
  const [cats, setCats] = useState<Category[] | null>(null);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const toast = useToast();

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("categories").select("*").eq("store_id", store.id).order("sort_order").order("created_at");
    if (error) return toast.show(errMsg(error));
    setCats(data as Category[]);
  }, [store.id, toast.show]);
  useEffect(() => { void load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const sort = (cats?.reduce((m, c) => Math.max(m, c.sort_order), 0) ?? 0) + 1;
    const { error } = await supabase.from("categories").insert({ store_id: store.id, name: name.trim(), sort_order: sort });
    if (error) return toast.show(errMsg(error));
    setName("");
    void load();
  }

  async function rename(c: Category) {
    if (!editName.trim()) return;
    const { error } = await supabase.from("categories").update({ name: editName.trim() }).eq("id", c.id);
    if (error) return toast.show(errMsg(error));
    setEditId(null);
    void load();
  }

  async function move(i: number, dir: -1 | 1) {
    if (!cats) return;
    const j = i + dir;
    if (j < 0 || j >= cats.length) return;
    const next = [...cats];
    [next[i], next[j]] = [next[j], next[i]];
    setCats(next);
    const results = await Promise.all(next.map((c, idx) => (c.sort_order === idx + 1 ? null : supabase.from("categories").update({ sort_order: idx + 1 }).eq("id", c.id))));
    const failed = results.find((r) => r?.error);
    if (failed?.error) toast.show(errMsg(failed.error));
    void load();
  }

  async function remove(c: Category) {
    if (!confirm(`Delete category “${c.name}”? Cakes in it will become uncategorised (not deleted).`)) return;
    const { error } = await supabase.from("categories").delete().eq("id", c.id);
    if (error) return toast.show(errMsg(error));
    void load();
  }

  return (
    <section className="stack">
      <h1 style={{ fontSize: 22 }}>Categories</h1>
      <p className="muted small" style={{ margin: 0 }}>These appear as chips at the top of your menu, in this order.</p>
      <form className="row" onSubmit={add}>
        <input className="input" placeholder="New category, e.g. Kids theme" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} aria-label="New category name" />
        <button className="btn primary">Add</button>
      </form>
      {!cats ? <div className="spinner" role="status" aria-label="Loading" /> : (
        <ol className="list" style={{ padding: 0, listStyle: "none" }}>
          {cats.map((c, i) => (
            <li key={c.id} className="card list-item">
              {editId === c.id ? (
                <form className="row" style={{ flex: 1 }} onSubmit={(e) => { e.preventDefault(); void rename(c); }}>
                  <input className="input" autoFocus maxLength={40} value={editName} onChange={(e) => setEditName(e.target.value)} aria-label="Category name" />
                  <button className="btn primary sm">Save</button>
                  <button type="button" className="btn sm" onClick={() => setEditId(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  <span className="li-main t">{c.name}</span>
                  <button className="btn icon-btn ghost" aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button className="btn icon-btn ghost" aria-label={`Move ${c.name} down`} disabled={i === cats.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <button className="btn sm" onClick={() => { setEditId(c.id); setEditName(c.name); }}>Rename</button>
                  <button className="btn sm danger" onClick={() => remove(c)} aria-label={`Delete ${c.name}`}>Delete</button>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {toast.node}
    </section>
  );
}
