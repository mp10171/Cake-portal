import type { PlanCode } from "../config";
import type { Badge } from "./flavours";
import type { CakeSize } from "./regular";
import type { DeliveryRate } from "./delivery";

export interface PublicPhoto { path: string; thumb: string | null }

export interface PublicCake {
  id: string;
  category_id: string | null;
  name: string;
  flavour: string | null;
  description: string | null;
  price_per_kg: number;
  min_weight_kg: number;
  is_eggless: boolean;
  is_featured: boolean;
  badge?: Badge | null;
  code?: string | null;
  is_regular?: boolean;
  sizes?: CakeSize[] | null;
  photos: PublicPhoto[];
}

export interface PublicStore {
  id: string;
  slug: string;
  name: string;
  branch: string | null;
  city: string | null;
  address: string | null;
  maps_url: string | null;
  phone: string | null;
  whatsapp: string | null;
  hours: string | null;
  tagline: string | null;
  order_note: string | null;
  logo_path: string | null;
  offer_banner: string | null;
  all_eggless?: boolean;
  cover_path?: string | null;
  delivery_available?: boolean;
  delivery_note?: string | null;
  menu_mode?: "menu" | "album";
  protect_photos?: boolean;
  /** Shop name + © burned into new photos and shown over photos on the menu. */
  watermark_photos?: boolean;
  /** Thumbnail the owner chose for the "Cakes" box on the main page. */
  cakes_cover_path?: string | null;
  delivery_rates?: DeliveryRate[] | null;
}

export type PublicMenu =
  | { available: true; store: PublicStore; categories: { id: string; name: string; parent_id?: string | null; kind?: "cake" | "section"; cover_path?: string | null }[]; cakes: PublicCake[] }
  | { available: false; store: Pick<PublicStore, "name" | "branch" | "phone" | "logo_path"> };

export type EffectiveStatus = "trial" | "active" | "expired" | "suspended";

export interface Store extends PublicStore {
  owner_name: string | null;
  owner_whatsapp: string | null;
  owner_phone: string | null;
  owner_email: string | null;
  status: "trial" | "active" | "suspended";
  plan: PlanCode;
  trial_ends_at: string;
  paid_until: string;
  created_at: string;
  updated_at: string;
  last_active_at: string | null;
  effective_status?: EffectiveStatus;
}

export interface Category { id: string; store_id: string; name: string; sort_order: number; created_at: string; parent_id: string | null; kind?: "cake" | "section"; cover_path?: string | null }

export interface CakePhoto { id: string; store_id: string; cake_id: string; path: string; thumb_path: string | null; sort_order: number; watermarked?: boolean }

export interface Cake {
  id: string;
  store_id: string;
  category_id: string | null;
  name: string;
  flavour: string | null;
  description: string | null;
  price_per_kg: number;
  min_weight_kg: number;
  is_eggless: boolean;
  is_featured: boolean;
  is_visible: boolean;
  is_sample: boolean;
  badge: Badge | null;
  code: string | null;
  is_regular?: boolean;
  sizes?: CakeSize[] | null;
  sort_order: number;
  cake_photos?: CakePhoto[];
}
