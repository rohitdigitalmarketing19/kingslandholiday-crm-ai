import { useEffect, useState } from 'react';

export interface AgencyBranding {
  companyName: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string;
}

const EMPTY_BRANDING: AgencyBranding = {
  companyName: '',
  tagline: '',
  website: '',
  email: '',
  phone: '',
  address: '',
  logoUrl: '',
};

let cachedBranding: AgencyBranding | null = null;
let inflightPromise: Promise<AgencyBranding> | null = null;

export async function fetchAgencyBranding(forceRefresh = false): Promise<AgencyBranding> {
  if (cachedBranding && !forceRefresh) return cachedBranding;
  if (inflightPromise && !forceRefresh) return inflightPromise;

  inflightPromise = fetch('/api/settings')
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const branding: AgencyBranding = {
        companyName: data?.company_name || '',
        tagline: data?.tagline || '',
        website: data?.website || '',
        email: data?.email || '',
        phone: data?.phone || '',
        address: data?.address || '',
        logoUrl: data?.logo_url || '',
      };
      cachedBranding = branding;
      return branding;
    })
    .catch(() => EMPTY_BRANDING)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function useAgencyBranding(): AgencyBranding {
  const [branding, setBranding] = useState<AgencyBranding>(cachedBranding || EMPTY_BRANDING);

  useEffect(() => {
    let active = true;
    fetchAgencyBranding().then((data) => {
      if (active) setBranding(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return branding;
}
