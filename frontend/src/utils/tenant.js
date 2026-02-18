/**
 * Multi-tenant utility functions for detecting and managing tenant context
 */

/**
 * Extract tenant information from the current hostname
 * @returns {Object} Tenant information object
 */
export const getTenantInfo = () => {
  const hostname = window.location.hostname;
  const protocol = window.location.protocol;
  const port = window.location.port;

  // Production: tenant.dentalnote.ai
  if (hostname.includes("dentalnote.ai") && hostname !== "dentalnote.ai") {
    const subdomain = hostname.split(".")[0];
    return {
      isTenant: true,
      tenantSlug: subdomain,
      isProduction: true,
      baseURL: `${protocol}//${hostname}`,
      publicURL: `${protocol}//dentalnote.ai`,
      apiURL: "https://dental-note-ai-api-facb03337757.herokuapp.com",
    };
  }

  // Development: tenant.localhost:5173
  if (hostname.includes("localhost") && hostname !== "localhost") {
    const subdomain = hostname.split(".")[0];
    return {
      isTenant: true,
      tenantSlug: subdomain,
      isProduction: false,
      baseURL: `${protocol}//${hostname}${port ? `:${port}` : ""}`,
      publicURL: `${protocol}//localhost${port ? `:${port}` : ""}`,
      apiURL: "http://localhost:8000",
    };
  }

  // Main domain (public schema)
  return {
    isTenant: false,
    tenantSlug: null,
    isProduction: hostname.includes("dentalnote.ai"),
    baseURL: `${protocol}//${hostname}${port ? `:${port}` : ""}`,
    publicURL: `${protocol}//${hostname}${port ? `:${port}` : ""}`,
    apiURL: hostname.includes("dentalnote.ai")
      ? "https://dental-note-ai-api-facb03337757.herokuapp.com"
      : "http://localhost:8000",
  };
};

/**
 * Check if current context is a tenant subdomain
 * @returns {boolean} True if on tenant subdomain
 */
export const isTenantContext = () => {
  return getTenantInfo().isTenant;
};

/**
 * Get the current tenant slug (subdomain)
 * @returns {string|null} Tenant slug or null if not in tenant context
 */
export const getCurrentTenantSlug = () => {
  return getTenantInfo().tenantSlug;
};

/**
 * Generate tenant subdomain URL
 * @param {string} tenantSlug - The tenant subdomain
 * @returns {string} Full tenant URL
 */
export const generateTenantURL = (tenantSlug) => {
  const { isProduction } = getTenantInfo();

  if (isProduction) {
    return `https://${tenantSlug}.dentalnote.ai`;
  } else {
    return `http://${tenantSlug}.localhost:5173`;
  }
};

/**
 * Redirect to tenant subdomain
 * @param {string} tenantSlug - The tenant subdomain
 * @param {string} path - Optional path to append
 */
export const redirectToTenant = (tenantSlug, path = "/") => {
  const tenantURL = generateTenantURL(tenantSlug);
  window.location.href = `${tenantURL}${path}`;
};

/**
 * Redirect to main domain (public schema)
 * @param {string} path - Optional path to append
 */
export const redirectToPublic = (path = "/") => {
  const { publicURL } = getTenantInfo();
  window.location.href = `${publicURL}${path}`;
};

/**
 * Get tenant-aware storage key
 * @param {string} key - Base storage key
 * @returns {string} Tenant-prefixed storage key
 */
export const getTenantStorageKey = (key) => {
  const tenantSlug = getCurrentTenantSlug();
  return tenantSlug ? `tenant_${tenantSlug}_${key}` : key;
};

/**
 * Store data in tenant-aware localStorage
 * @param {string} key - Storage key
 * @param {any} value - Value to store
 */
export const setTenantStorage = (key, value) => {
  const tenantKey = getTenantStorageKey(key);
  localStorage.setItem(
    tenantKey,
    typeof value === "string" ? value : JSON.stringify(value),
  );
};

/**
 * Retrieve data from tenant-aware localStorage
 * @param {string} key - Storage key
 * @param {boolean} parseJSON - Whether to parse as JSON
 * @returns {any} Stored value or null
 */
export const getTenantStorage = (key, parseJSON = false) => {
  const tenantKey = getTenantStorageKey(key);
  const value = localStorage.getItem(tenantKey);

  if (!value) return null;

  if (parseJSON) {
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }

  return value;
};

/**
 * Remove data from tenant-aware localStorage
 * @param {string} key - Storage key
 */
export const removeTenantStorage = (key) => {
  const tenantKey = getTenantStorageKey(key);
  localStorage.removeItem(tenantKey);
};

/**
 * Clear all tenant-specific storage
 */
export const clearTenantStorage = () => {
  const tenantSlug = getCurrentTenantSlug();
  if (!tenantSlug) return;

  const prefix = `tenant_${tenantSlug}_`;
  const keysToRemove = [];

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(prefix)) {
      keysToRemove.push(key);
    }
  }

  keysToRemove.forEach((key) => localStorage.removeItem(key));
};
