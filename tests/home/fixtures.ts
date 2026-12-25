import { test as base } from '@playwright/test';
export { expect } from '@playwright/test';

export const test = base.extend<{ dismissProfileCreation: boolean; dismissCommandIntro: boolean; dismissStory: boolean; dismissPrologue: boolean; dismissWalkthrough: boolean; dialogHandlers: void }>({
  dismissProfileCreation: [true, { option: true }],
  dismissCommandIntro: [true, { option: true }],
  dismissStory: [true, { option: true }],
  dismissPrologue: [true, { option: true }],
  dismissWalkthrough: [true, { option: true }],
  dialogHandlers: [async ({ page, dismissProfileCreation, dismissCommandIntro, dismissStory, dismissPrologue, dismissWalkthrough }, use) => {
    if (dismissProfileCreation) {
      await page.addLocatorHandler(page.getByTestId('start-game'), async (start) => {
        await start.click();
        const form = page.getByTestId('required-profile-creation');
        await form.getByTestId('profile-language-de').check();
        await form.getByTestId('profile-name').fill('Test');
        await form.getByTestId('create-profile').click();
      });
    }
    if (dismissPrologue) {
      await page.addLocatorHandler(page.getByTestId('campaign-prologue'), async (dialog) => {
        await dialog.getByTestId('prologue-action').click();
      });
    }
    if (dismissWalkthrough) {
      await page.addLocatorHandler(page.getByTestId('walkthrough-invitation'), async (invitation) => {
        await invitation.getByTestId('walkthrough-skip').click();
      });
    }
    if (dismissCommandIntro) {
      await page.addLocatorHandler(page.getByTestId('command-intro'), async (dialog) => {
        await dialog.getByTestId('close-command-intro').click();
      });
    }
    if (dismissStory) {
      await page.addLocatorHandler(page.getByTestId('story-dialog'), async (dialog) => {
        await dialog.getByTestId('story-skip').click();
      });
    }
    await use();
  }, { auto: true }],
});
