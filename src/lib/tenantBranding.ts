export interface ShowcaseTenant {
  id: string;
  name: string;
  logo_url?: string | null;
  brand_color: string;
  stamps_required: number;
  reward_name: string;
  address?: string | null;
  phone?: string | null;
}

export const DEFAULT_SHOWCASE_TENANT: ShowcaseTenant = {
  id: 'default-kebab',
  name: 'Stampify Club',
  brand_color: '#141418',
  stamps_required: 10,
  reward_name: 'Odměna dle výběru zdarma',
  address: null,
  phone: null,
};

/** Přepíše starý kebab seed na čistý univerzální Stampify showcase vzhled, ale zachová vlastní nové podniky */
export function normalizeShowcaseTenant(raw?: Partial<ShowcaseTenant> | null): ShowcaseTenant {
  if (!raw) return DEFAULT_SHOWCASE_TENANT;
  const isLegacyKebab =
    raw.id === 'default-kebab' &&
    (!raw.name || raw.name === 'Sambal Kebab' || raw.reward_name === 'Kebab zdarma');

  if (isLegacyKebab) {
    return {
      ...DEFAULT_SHOWCASE_TENANT,
      id: raw.id || 'default-kebab',
      logo_url: raw.logo_url || null,
      stamps_required: raw.stamps_required || 10,
    };
  }

  return {
    id: raw.id || 'default-kebab',
    name: raw.name || 'Stampify Club',
    logo_url: raw.logo_url || null,
    brand_color: raw.brand_color || '#141418',
    stamps_required: raw.stamps_required || 10,
    reward_name: raw.reward_name || 'Odměna zdarma',
    address: raw.address || null,
    phone: raw.phone || null,
  };
}
