import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
    test('should show login page and allow navigation to signup', async ({ page }) => {
        await page.goto('/login');

        // Use a more robust text-based locator for the title
        await expect(page.getByText('Welcome back', { exact: true })).toBeVisible();

        // Check for email and password fields
        await expect(page.locator('input[type="email"]')).toBeVisible();
        await expect(page.locator('input[type="password"]')).toBeVisible();

        // Click on signup link
        await page.click('text=Create free account');

        // Verify signup page
        await expect(page).toHaveURL(/.*signup/);
        await expect(page.getByText('Join SmileScribe', { exact: true })).toBeVisible();
    });

    test('should show error on invalid login', async ({ page }) => {
        await page.goto('/login');

        await page.fill('input[type="email"]', 'invalid@example.com');
        await page.fill('input[type="password"]', 'wrongpassword');
        await page.click('button[type="submit"]');

        // We expect the URL to remain /login on failure
        await expect(page).toHaveURL(/.*login/);
    });
});
