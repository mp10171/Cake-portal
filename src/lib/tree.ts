/** Folder tree helpers for nested categories (max 4 levels). */
export interface FolderLike { id: string; name: string; parent_id?: string | null; sort_order?: number; kind?: FolderKind; cover_path?: string | null }
/** Top-level folders: "cake" = inside Cakes › Customize cakes, "section" = on the main page (Chocolates, Gift Hampers…). */
export type FolderKind = "cake" | "section";

/** Case-insensitive A→Z compare, numbers in natural order ("2 kg" before "10 kg"). */
export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { sensitivity: "base", numeric: true });
export const isAZ = (list: { name: string }[]) => list.every((x, i) => i === 0 || byName(list[i - 1], x) <= 0);

/** The top-level folder above (or equal to) this one. */
export function rootOf<T extends FolderLike>(all: T[], id: string | null): T | undefined {
  return pathOf(all, id)[0];
}
/** Photos in a main-page section are items (chocolates, hampers…) ordered by quantity, not cakes by kg. */
export const inSection = (all: FolderLike[], id: string | null) => rootOf(all, id)?.kind === "section";

export const MAX_DEPTH = 4;

export function childrenOf<T extends FolderLike>(all: T[], parentId: string | null): T[] {
  return all.filter((c) => (c.parent_id ?? null) === parentId);
}

export function pathOf<T extends FolderLike>(all: T[], id: string | null): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  let cur = id ? all.find((c) => c.id === id) : undefined;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    out.unshift(cur);
    cur = cur.parent_id ? all.find((c) => c.id === cur!.parent_id) : undefined;
  }
  return out;
}

export const depthOf = (all: FolderLike[], id: string | null) => pathOf(all, id).length;

/** "Birthday › Boy" */
export const pathLabel = (all: FolderLike[], id: string | null, sep = " › ") => pathOf(all, id).map((c) => c.name).join(sep);

/** The folder itself and every folder below it. */
export function subtreeIds(all: FolderLike[], id: string): Set<string> {
  const ids = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of all) if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) { ids.add(c.id); grew = true; }
  }
  return ids;
}

/** Depth-first list for <select> options, with indentation by level. */
export function flatTree<T extends FolderLike>(all: T[]): { folder: T; depth: number }[] {
  const out: { folder: T; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const c of childrenOf(all, parent)) { out.push({ folder: c, depth }); if (depth < MAX_DEPTH) walk(c.id, depth + 1); }
  };
  walk(null, 1);
  return out;
}

/** Suggested cake-shop folders (based on a real shop's menu sketch). Existing folders with the same name are reused. */
export interface TemplateNode { name: string; children?: TemplateNode[] }
export const SUGGESTED_FOLDERS: TemplateNode[] = [
  { name: "Birthday cake", children: [{ name: "Boy" }, { name: "Girl" }, { name: "Multi kids cake" }, { name: "Husband & Wife" }] },
  { name: "Engagement", children: [{ name: "3D cake" }, { name: "Real flowers" }, { name: "Artificial flowers" }] },
  { name: "Baby shower cake" },
  { name: "Happy journey" },
  { name: "Welcome baby cake", children: [{ name: "Boy" }, { name: "Girl" }, { name: "Welcome home" }] },
  { name: "500 gm cake" },
  { name: "Mini cake" },
];
