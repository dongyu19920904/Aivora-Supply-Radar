import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { supabaseAdmin as supabase } from '@/lib/supabase-admin';
import { fetchAllSupabasePages } from './supabase-pagination';

export interface OfficialAppRow {
  apple_app_id: string;
  slug: string;
  name: string;
  is_active: boolean;
  target_countries: string[];
}

export interface OfficialPriceRow {
  apple_app_id: string;
  country: string;
  subscription_name: string;
  original_price_str: string;
  price_rmb: number;
  updated_at: string;
}

async function fetchOfficialApps(): Promise<OfficialAppRow[]> {
  try {
    const { data, error } = await supabase
      .from('apple_store_apps')
      .select('apple_app_id, slug, name, is_active, target_countries')
      .eq('is_active', true);

    if (error) console.error('Error fetching official apps:', error);
    return error ? [] : data || [];
  } catch (error) {
    console.warn('Official app list unavailable:', error instanceof Error ? error.message : 'unknown');
    return [];
  }
}

async function fetchOfficialPrices(): Promise<OfficialPriceRow[]> {
  try {
    // Read in unique-key order: a price change must not move a row across
    // page boundaries. Restore the inexpensive-first display order afterward.
    const rows = await fetchAllSupabasePages<OfficialPriceRow>(async (from, to) => {
      const { data, error } = await supabase
        .from('apple_store_prices')
        .select('apple_app_id, country, subscription_name, original_price_str, price_rmb, updated_at')
        .order('apple_app_id').order('country').order('subscription_name')
        .range(from, to);
      if (error) throw error;
      return data || [];
    });
    return rows.sort((a, b) => a.price_rmb - b.price_rmb);
  } catch (error) {
    console.warn('Official price list unavailable:', error instanceof Error ? error.message : 'unknown');
    return [];
  }
}

const getCachedOfficialApps = unstable_cache(
  fetchOfficialApps,
  ['official-apps'],
  { revalidate: 86400, tags: ['official-app-list'] },
);

const getCachedOfficialPrices = unstable_cache(
  fetchOfficialPrices,
  ['official-prices-paginated-v1'],
  { revalidate: 86400, tags: ['official-prices'] },
);

export const getOfficialApps = cache(getCachedOfficialApps);
export const getOfficialPrices = cache(getCachedOfficialPrices);

export const getOfficialAppByIdentifier = cache(async (identifier: string) => {
  const apps = await getOfficialApps();
  return apps.find(app => (
    app.slug === identifier || app.apple_app_id === identifier
  )) || null;
});
