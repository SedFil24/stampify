import type { ShowcaseTenant } from '@/lib/tenantBranding';

export interface BusinessBranding {
  name: string;
  logoUrl?: string | null;
  primaryColor: string;
  accentColor: string;
}

export interface BusinessFeatureFlags {
  hasWallet: boolean;
  hasTotp: boolean;
  hasPinLogin: boolean;
}

export interface BusinessConfig extends BusinessFeatureFlags {
  branding: BusinessBranding;
}

function envFlag(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  return value.toLowerCase() !== 'false' && value !== '0';
}

/** Výchozí konfigurace pro Stampify showcase — všechny funkce zapnuté */
export const DEFAULT_BUSINESS_CONFIG: BusinessConfig = {
  hasWallet: envFlag(process.env.NEXT_PUBLIC_FEATURE_WALLET, true),
  hasTotp: envFlag(process.env.NEXT_PUBLIC_FEATURE_TOTP, true),
  hasPinLogin: envFlag(process.env.NEXT_PUBLIC_FEATURE_PIN_LOGIN, true),
  branding: {
    name: 'Stampify Club',
    logoUrl: null,
    primaryColor: '#141418',
    accentColor: '#ea580c',
  },
};

type TenantWithOptionalFlags = Partial<ShowcaseTenant> & {
  has_wallet?: boolean | null;
  has_totp?: boolean | null;
  has_pin_login?: boolean | null;
  accent_color?: string | null;
  features?: Partial<BusinessFeatureFlags> | null;
};

/** Sloučí výchozí feature flags s případným nastavením konkrétního podniku ze Supabase */
export function resolveBusinessConfig(tenant?: TenantWithOptionalFlags | null): BusinessConfig {
  if (!tenant) return DEFAULT_BUSINESS_CONFIG;

  return {
    hasWallet:
      tenant.features?.hasWallet ??
      tenant.has_wallet ??
      DEFAULT_BUSINESS_CONFIG.hasWallet,
    hasTotp:
      tenant.features?.hasTotp ??
      tenant.has_totp ??
      DEFAULT_BUSINESS_CONFIG.hasTotp,
    hasPinLogin:
      tenant.features?.hasPinLogin ??
      tenant.has_pin_login ??
      DEFAULT_BUSINESS_CONFIG.hasPinLogin,
    branding: {
      name: tenant.name || DEFAULT_BUSINESS_CONFIG.branding.name,
      logoUrl: tenant.logo_url ?? DEFAULT_BUSINESS_CONFIG.branding.logoUrl,
      primaryColor: tenant.brand_color || DEFAULT_BUSINESS_CONFIG.branding.primaryColor,
      accentColor: tenant.accent_color || DEFAULT_BUSINESS_CONFIG.branding.accentColor,
    },
  };
}
