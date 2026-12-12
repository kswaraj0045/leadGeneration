import { test, expect } from '@playwright/test';

test.describe('VIASET B2B Lead Generation End-to-End Journey', () => {
  test('Register -> Search -> Match -> Reveal Contact -> Save -> Export', async ({ page }) => {
    const uniqueSuffix = Date.now();
    const testEmail = `e2e-buyer-${uniqueSuffix}@semicon-e2e.io`;

    // 1. REGISTER a new organization & user
    await page.goto('/register');
    await page.getByPlaceholder('Dr. Rajesh Patel').fill('E2E Procurement Lead');
    await page.getByPlaceholder('name@semiconductor.com').fill(testEmail);
    await page.getByPlaceholder('Acme Microelectronics Pvt Ltd').fill(`E2E Systems ${uniqueSuffix}`);
    await page.getByPlaceholder('At least 8 characters').fill('StrongPass123!');
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/app\/overview/, { timeout: 15000 });

    // 2. SEARCH companies in Discover Companies
    await page.goto('/app/discovery');
    const searchInput = page.getByPlaceholder('Search by company name, service, product, or location...');
    await searchInput.fill('PCB');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 10000 });

    // 3. REVEAL CONTACT from Decision Makers tab in Discovery (or Company Detail Modal)
    await page.getByRole('button', { name: 'Decision Makers' }).click();
    const revealBtn = page.getByRole('button', { name: 'Reveal Contact' }).first();
    await expect(revealBtn).toBeVisible({ timeout: 10000 });
    await revealBtn.click();
    await expect(page.getByText('Revealed').first()).toBeVisible({ timeout: 10000 });

    // 4. MATCH on Find Business Partners (/app/matching)
    await page.goto('/app/matching');
    const parseTextarea = page.getByPlaceholder(/Need IATF 16949 certified PCB assembly/i);
    await parseTextarea.fill('Looking for PCB Assembly and Microcontrollers suppliers in India');
    await page.getByRole('button', { name: 'Extract Criteria' }).click();
    await expect(page.getByText(/Extracted criteria/i)).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: 'Find Matching Companies' }).first().click();
    await expect(page.getByText(/Matching Companies \(/i)).toBeVisible({ timeout: 15000 });

    // 5. SAVE company from Matching results
    const saveCompanyBtn = page.getByRole('button', { name: 'Save Company' }).first();
    await expect(saveCompanyBtn).toBeVisible({ timeout: 10000 });
    await saveCompanyBtn.click();
    await expect(page.getByRole('button', { name: 'Saved to Pipeline' }).first()).toBeVisible({ timeout: 10000 });

    // 6. EXPORT saved companies from Saved Workspace (/app/workspace)
    await page.goto('/app/workspace');
    await expect(page.getByRole('heading', { name: 'Saved Companies' })).toBeVisible({ timeout: 10000 });

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('saved_companies_csv.csv');

    // 7. VERIFY Wave 2 routes (/app/enrich and /app/sequences) render cleanly
    await page.goto('/app/enrich');
    await expect(page.getByRole('heading', { name: /Enrich/i })).toBeVisible({ timeout: 10000 });

    await page.goto('/app/sequences');
    await expect(page.getByRole('heading', { name: /Sequences/i })).toBeVisible({ timeout: 10000 });
  });
});
