import { expect, test } from '@playwright/test';
import { enterFreshLacuna, importCards } from './fixtures/lacunaApp';
import { learnEveryCard } from './fixtures/learntCards';

// Regression for #453: Progress explains leeches and routes to the affected cards.
test('Leech count links to the leech cards it counts', async ({ page }) => {
  await enterFreshLacuna(page);
  await importCards(page, 'Leech check', ['Stubborn fact\tanswer', 'Easy fact\tanswer']);
  await expect(page).toHaveURL(/\/lesson\//);

  // Reviewing a card into leech territory takes many sessions; set its lapses directly.
  await learnEveryCard(page);
  await learnEveryCard(page, { lapses: 8 }, 'Stubborn fact');

  await page.goto('/#/analytics');
  await page.reload();
  await page.getByRole('radio', { name: 'Weakest' }).click();
  await page.getByRole('button', { name: 'Often missed' }).click();
  await expect(page).toHaveURL(/#\/search\?filter=leech$/);
  await expect(page.getByText('Stubborn fact').first()).toBeVisible();
  await expect(page.getByText('Easy fact')).toHaveCount(0);
});
