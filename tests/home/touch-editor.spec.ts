import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { expectOrder, openWorkspace } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

async function touchDrag(page: Page, source: Locator) {
  const session = await page.context().newCDPSession(page);
  const bounds = (await source.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  return {
    async move(target: Locator, offset = 5) {
      const box = (await target.boundingBox())!;
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + offset }],
      });
    },
    async finish(cancel = false) {
      await session.send('Input.dispatchTouchEvent', {
        type: cancel ? 'touchCancel' : 'touchEnd',
        touchPoints: [],
      });
      await session.detach();
    },
  };
}

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await page.getByTestId('program-list').evaluate((list) => list.scrollIntoView({ block: 'center', behavior: 'instant' }));
});

test('previews and inserts a command once by touch', async ({ page }) => {
  const drag = await touchDrag(page, page.getByTestId('command-input'));

  await drag.move(page.getByTestId('program-list'), 60);

  await expect(page.getByTestId('drop-preview')).toBeVisible({ timeout: 2000 });
  await drag.finish();
  await expectOrder(page.getByTestId('program-row'), 'input');
});

test('taps to append and drags to insert and reorder instructions', async ({ page }) => {
  const rows = page.getByTestId('program-row');
  await page.getByTestId('command-input').tap();
  await page.getByTestId('command-input').tap();

  const insert = await touchDrag(page, page.getByTestId('command-output'));
  await insert.move(rows.last());
  await insert.finish();

  await expectOrder(rows, 'input', 'output', 'input');

  const reorder = await touchDrag(page, page.getByTestId('instruction-handle').nth(1));
  await reorder.move(page.getByTestId('program-drop-end'));
  await reorder.finish();

  await expectOrder(rows, 'input', 'input', 'output');
});

test('inserts and moves a comment by touch', async ({ page }) => {
  await page.getByTestId('command-input').tap();
  const comment = page.getByTestId('comment-row');
  const insert = await touchDrag(page, page.getByTestId('command-comment'));
  await insert.move(page.getByTestId('program-row'));
  await insert.finish();
  await page.getByTestId('comment-dialog-textarea').fill('Start');
  await page.getByTestId('save-comment').click();
  await expect(comment).toHaveAttribute('data-row-position', '0');
  await page.getByTestId('program-list').evaluate(list => list.scrollIntoView({ block: 'center', behavior: 'instant' }));

  const reorder = await touchDrag(page, page.getByTestId('comment-handle'));
  await reorder.move(page.getByTestId('program-drop-end'));
  await reorder.finish();

  await expect(comment).toHaveAttribute('data-row-position', '1');
});

for (const cancel of [true, false]) {
  test(cancel ? 'discards a cancelled touch' : 'discards a touch released outside the list', async ({ page }) => {
    const drag = await touchDrag(page, page.getByTestId('command-input'));
    await drag.move(page.getByTestId('program-list'), 60);
    await expect(page.getByTestId('drop-preview')).toBeVisible();

    if (!cancel) await drag.move(page.getByTestId('command-output'));
    await drag.finish(cancel);

    await expect(page.getByTestId('drop-preview')).toHaveCount(0);
    await expect(page.getByTestId('program-row')).toHaveCount(0);
    await page.getByTestId('command-output').tap();
    await expectOrder(page.getByTestId('program-row'), 'output');
  });
}

test('scrolls a long program until the final slot is reachable by touch', async ({ page }) => {
  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill('INPUT\n'.repeat(24));
  await page.getByTestId('officezero-program-apply').click();
  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('program-list').evaluate(list => window.scrollBy({ top: list.getBoundingClientRect().top - 180, behavior: 'instant' }));
  const drag = await touchDrag(page, page.getByTestId('command-output'));
  const box = (await page.getByTestId('program-list').boundingBox())!;

  await drag.move(page.getByTestId('program-list'), 834 - box.y);

  await expect(page.getByTestId('program-drop-end')).toBeInViewport();
  await drag.finish();
  await expect(page.getByTestId('program-row')).toHaveCount(25);
  await expect(page.getByTestId('program-row').last()).toHaveAttribute('data-op', 'output');
});
