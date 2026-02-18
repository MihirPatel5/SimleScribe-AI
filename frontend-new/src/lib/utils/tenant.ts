export interface TenantInfo {
  isTenant: boolean;
  tenantSlug: string | null;
  baseURL: string;
  publicURL: string;
}

export function getTenantInfo(): TenantInfo {
  const hostname = window.location.hostname;
  const parts = hostname.split('.');

  // Check for tenant subdomain
  if (parts.length >= 3 && parts[0] !== 'app' && parts[0] !== 'www') {
    return {
      isTenant: true,
      tenantSlug: parts[0],
      baseURL: `https://app.smilescribe.ai`,
      publicURL: `https://smilescribe.ai`,
    };
  }

  return {
    isTenant: false,
    tenantSlug: null,
    baseURL: window.location.origin,
    publicURL: window.location.origin,
  };
}
