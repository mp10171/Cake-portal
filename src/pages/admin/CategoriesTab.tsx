import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ListOrdered, Pencil, Plus, Trash2 } from "lucide-react";
import type { StoreProps } from "./AdminApp";
import type { Category } from "../../lib/types";
import { errMsg, supabase } from "../../lib/supabase";
import { useFeedback } from "../../components/Feedback";
import EmptyState from "../../components/EmptyState";

export default function CategoriesTab({ store }: StoreProps) {
  const [cats, setCats] = useState<Category[] | null>(null);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const { toast, confirm } = useFeedback();

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("categories").select("*").eq("store_id", store.id).order("sort_order").order("created_at");
    if (error) return toast(errMsg(error), "err");
    setCats(data as Category[]);
  }, [store.id, toast]);
  useEffect(() => { void load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const sort = (cats?.reduce((m, c) => Math.max(m, c.sort_order), 0) ?? 0) + 1;
    const { error } = await supabase.from("categories").insert({ store_id: store.id, name: name.trim(), sort_order: sort });
    if (error) return toast(errMsg(error), "err");
    toast(`Category “${name.trim()}” added`);
    setName("");
    void load();
  }

  async function rename(c: Category) {
    if (!editName.trim()) return;
    const { error } = await supabase.from("categories").update({ name: editName.trim() }).eq("id", c.id);
    if (error) return toast(errMsg(error), "err");
    toast("Category renamed");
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
    if (failed?.error) toast(errMsg(failed.error), "err");
    void load();
  }

  async function remove(c: Category) {
    const ok = await confirm({ title: `Delete “${c.name}”?`, message: "Cakes in this category will become uncategorised. They will not be deleted.", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    const { error } = await supabase.from("categories").delete().eq("id", c.id);
    if (error) return toast(errMsg(error), "err");
    toast("Category deleted");
    void load();
  }

  return (
    <section className="stack">
      <div className="page-head"><h1 className="h1">Categories</h1></div>
      <p className="muted">These appear as chips at the top of your menu, in this order.</p>
      <form className="card pad row" onSubmit={add}>
        <input className="input" placeholder="New category, e.g. Kids theme" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} aria-label="New category name" />
        <button className="btn primary" disabled={!name.trim()}><Plus size={18} />Add</button>
      </form>
      {!cats ? <div className="list">{[1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 64, borderRadius: 16 }} />)}</div> : cats.length === 0 ? (
        <div className="card"><EmptyState icon={<ListOrdered size={30} />} title="No categories" text="Add categories like Birthday, Anniversary or Photo cakes." /></div>
      ) : (
        <ol className="list" style={{ padding: 0, listStyle: "none", margin: 0 }}>
          {cats.map((c, i) => (
            <li key={c.id} className="card list-item">
              {editId === c.id ? (
                <form className="row wrap" style={{ flex: 1 }} onSubmit={(e) => { e.preventDefault(); void rename(c); }}>
                  <input className="input" style={{ flex: "1 1 180px" }} autoFocus maxLength={40} value={editName} onChange={(e) => setEditName(e.target.value)} aria-label="Category name" />
                  <button className="btn primary sm">Save</button>
                  <button type="button" className="btn sm" onClick={() => setEditId(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  <span className="thumb" style={{ width: 40, height: 40, borderRadius: 12, fontWeight: 800 }}>{i + 1}</span>
                  <span className="li-main li-title">{c.name}</span>
                  <button className="btn icon-btn ghost" aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={18} /></button>
                  <button className="btn icon-btn ghost" aria-label={`Move ${c.name} down`} disabled={i === cats.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} /></button>
                  <button className="btn icon-btn ghost" aria-label={`Rename ${c.name}`} onClick={() => { setEditId(c.id); setEditName(c.name); }}><Pencil size={18} /></button>
                  <button className="btn icon-btn ghost danger" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}><Trash2 size={18} /></button>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
