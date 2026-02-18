import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getTenantInfo } from './tenant';

describe('tenant utility', () => {
    beforeEach(() => {
        // Reset window.location mock
        vi.stubGlobal('location', {
            hostname: 'localhost',
            origin: 'http://localhost:5174',
        });
    });

    it('should detect localhost as non-tenant', () => {
        const info = getTenantInfo();
        expect(info.isTenant).toBe(false);
        expect(info.tenantSlug).toBeNull();
        expect(info.baseURL).toBe('http://localhost:5174');
    });

    it('should detect subdomain as tenant in production', () => {
        vi.stubGlobal('location', {
            hostname: 'clinic1.smilescribe.ai',
            origin: 'https://clinic1.smilescribe.ai',
        });
        const info = getTenantInfo();
        expect(info.isTenant).toBe(true);
        expect(info.tenantSlug).toBe('clinic1');
        expect(info.baseURL).toBe('https://app.smilescribe.ai');
    });

    it('should handle app subdomain as non-tenant', () => {
        vi.stubGlobal('location', {
            hostname: 'app.smilescribe.ai',
            origin: 'https://app.smilescribe.ai',
        });
        const info = getTenantInfo();
        expect(info.isTenant).toBe(false);
        expect(info.tenantSlug).toBeNull();
    });

    it('should handle www subdomain as non-tenant', () => {
        vi.stubGlobal('location', {
            hostname: 'www.smilescribe.ai',
            origin: 'https://www.smilescribe.ai',
        });
        const info = getTenantInfo();
        expect(info.isTenant).toBe(false);
        expect(info.tenantSlug).toBeNull();
    });
});
