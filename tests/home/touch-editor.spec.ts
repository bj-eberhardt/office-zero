import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { expectOrder, openWorkspace, seedProgress } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

async function touchDrag(page: Page, source: Locator, offsetX = 0) {
  const bounds = (await source.boundingBox())!;
  return touchDragAt(page, bounds.x + bounds.width / 2 + offsetX, bounds.y + bounds.height / 2);
}

async function touchDragAt(page: Page, x: number, y: number) {
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  async function moveBy(dx: number, dy: number, steps: number) {
    for (let step = 1; step <= steps; step++) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + dx * step / steps, y: y + dy * step / steps }],
      });
    }
  }

  return {
    moveBy,
    async move(target: Locator, offset = 5, steps = 1) {
      const box = (await target.boundingBox())!;
      await moveBy(box.x + box.width / 2 - x, box.y + offset - y, steps);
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

async function longPress(page: Page, source: Locator) {
  const drag = await touchDrag(page, source);
  // Chromium emulation doesn't reliably generate Android's long-press menu.
  const menuAllowed = await source.evaluate((element) => element.dispatchEvent(
    new PointerEvent('contextmenu', { pointerType: 'touch', bubbles: true, cancelable: true }),
  ));
  expect(menuAllowed).toBe(false);
  expect(await source.evaluate(element => element.closest('[draggable="true"]') !== null)).toBe(false);
  return drag;
}

test('keeps touch dragging after a long press on the palette and the row handle', async ({ page }) => {
  const input = page.getByTestId('command-input');
  await page.getByTestId('command-output').tap();
  const insert = await longPress(page, input);

  await insert.move(page.getByTestId('program-row'));
  await insert.finish();

  const rows = page.getByTestId('program-row');
  await expectOrder(rows, 'input', 'output');
  const reorder = await longPress(page, page.getByTestId('instruction-handle').first());

  await reorder.move(page.getByTestId('program-drop-end'));
  await reorder.finish();

  await expectOrder(rows, 'output', 'input');
  await expect(input).toHaveAttribute('draggable', 'true');
});

test('moves the first instruction down slowly without scrolling a fully visible list', async ({ page }) => {
  await page.getByTestId('command-input').tap();
  await page.getByTestId('command-output').tap();
  const list = page.getByTestId('program-list');
  await list.evaluate(element => window.scrollBy({ top: element.getBoundingClientRect().top - 500, behavior: 'instant' }));
  const top = (await list.boundingBox())!.y;
  const drag = await touchDrag(page, page.getByTestId('instruction-handle').first());

  await drag.move(list, 90, 8);
  await drag.finish();

  await expectOrder(page.getByTestId('program-row'), 'output', 'input');
  expect((await list.boundingBox())!.y).toBeCloseTo(top, 0);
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

async function openJumpProgram(page: Page) {
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await page.getByTestId('level-02-the-recurring-file').tap();
  for (const op of ['input', 'output', 'jump']) await page.getByTestId(`command-${op}`).tap();
  await page.getByTestId('program-list').evaluate(list => list.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(page.getByTestId('jump-arrow')).toHaveAttribute('data-target-line', '1');
}

for (const [source, offset] of [['jump-arrowhead', 0], ['jump-arrowhead', 17], ['jump-handle', 0]] as const) {
  test(`retargets a jump by touch from ${source} with horizontal offset ${offset}`, async ({ page }) => {
    await openJumpProgram(page);
    const drag = await touchDrag(page, page.getByTestId(source), offset);

    await drag.move(page.getByTestId('program-row').nth(1), 2, 8);

    await expect(page.getByTestId('jump-snap-edge')).toHaveAttribute('data-target-line', '2');
    await drag.finish();
    await expect(page.getByTestId('jump-arrow')).toHaveAttribute('data-target-line', '2');
    await expectOrder(page.getByTestId('program-row'), 'input', 'output', 'jump');
  });
}

test('scrolls the page without retargeting a jump when swiping on the arrow curve', async ({ page }) => {
  await openJumpProgram(page);
  const arrow = page.getByTestId('jump-arrow');
  const point = await arrow.evaluate((path: SVGPathElement) => {
    const middle = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
    return { x: middle.x, y: middle.y };
  });
  const before = await page.evaluate(() => window.scrollY);
  const swipe = await touchDragAt(page, point.x, point.y);

  await swipe.moveBy(0, 100, 8);
  await swipe.finish();

  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before);
  await expect(page.getByTestId('jump-snap-edge')).toHaveCount(0);
  await expect(arrow).toHaveAttribute('data-target-line', '1');
});

test('restores a jump when the touch on the arrowhead is cancelled', async ({ page }) => {
  await openJumpProgram(page);
  const drag = await touchDrag(page, page.getByTestId('jump-arrowhead'));
  await drag.move(page.getByTestId('program-row').nth(1), 2, 8);
  await expect(page.getByTestId('jump-snap-edge')).toHaveAttribute('data-target-line', '2');

  await drag.finish(true);

  await expect(page.getByTestId('jump-snap-edge')).toHaveCount(0);
  await expect(page.getByTestId('jump-arrow')).toHaveAttribute('data-target-line', '1');
});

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
