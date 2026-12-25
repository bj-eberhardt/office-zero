import { expect, type Locator, type Page } from '@playwright/test';
import catalog from '../../src/lib/debug/reference-programs.json' with { type: 'json' };
import { seedProfile } from './profileStorage';

const referencePrograms: Record<string, string[]> = catalog;

export async function openWorkspace(page: Page) {
  // Resume the first assignment without recording a win or replaying onboarding.
  await seedProfile(page, { selectedLevelId: '01-the-intake-switch' });
  await page.goto('/');
}

export async function applyReference(page: Page, id: string, solution = 0) {
  const source = page.getByTestId('officezero-program-source');
  if (!await source.isVisible()) await page.getByTestId('control-report-toggle').click();
  await source.fill(referencePrograms[id][solution]);
  await page.getByTestId('officezero-program-apply').click();
}

export async function disableSolutionAutoload(page: Page) {
  const toggle = page.getByTestId('debug-mode');
  await toggle.click();
  await page.getByTestId('debug-auto-solution').click();
  await toggle.click();
}

export async function seedProgress(page: Page, ...ids: string[]) {
  await seedProfile(page, { completed: ids });
}

export async function expectOrder(rows: Locator, ...ops: string[]) {
  await expect(rows).toHaveCount(ops.length);
  for (const [index, op] of ops.entries()) {
    await expect(rows.nth(index)).toHaveAttribute('data-op', op);
  }
}
