import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { en } from '../src/i18n/dictionaries/en';
import { ko } from '../src/i18n/dictionaries/ko';
import { installGoogleConsentFixture } from './helpers/consent';

const fileInput = (page: Page, card: string) =>
  page.getByRole('region', { name: card }).locator('input[type="file"]');

for (const [locale, dict] of [
  ['ko', ko],
  ['en', en],
] as const) {
  const t = dict.calc.spine;

  test(`/${locale}/spine makes a template that passes its own check on a 320px screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(`/${locale}/spine`);
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: t.actions.template }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('cover-template-313.9x216.0mm.pdf');
    await expect(page.getByText(t.actions.templateReady)).toBeVisible();

    await fileInput(page, t.check.title).setInputFiles(await download.path());
    await expect(page.getByText(t.check.match, { exact: true })).toBeVisible();

    await page.getByLabel(t.printerSpine).fill('13.4');
    await expect(page.getByText(t.check.width, { exact: true })).toBeVisible();
    await page.getByText(t.actions.inquiryPreview).click();
    await expect(page.getByText(t.inquiry.greeting)).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id} (${v.nodes.length})`)).toEqual([]);
  });
}

test('a copied link opens the same result and analytics never sees its values', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/ko/spine');
  const t = ko.calc.spine;
  await page.getByLabel(t.flap).fill('90');
  await page.getByRole('button', { name: t.actions.link }).click();
  await expect(page.getByText(t.actions.linkCopied)).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('/ko/spine#book=1');

  const opened = await context.newPage();
  await installGoogleConsentFixture(opened);
  // Stands in for the real tag, which reads the address once when it runs.
  await opened.route('https://www.googletagmanager.com/**', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: 'window.__addressSeenByAnalytics = location.href;',
    }),
  );
  await opened.addInitScript(() => {
    localStorage.setItem('printready.consent', JSON.stringify({ ads: false, analytics: true }));
  });
  await opened.goto(link);
  await expect(opened.getByText('493.9 × 216.0 mm')).toBeVisible();
  await expect(opened.getByText(t.fromLink)).toBeVisible();
  await expect
    .poll(() => opened.evaluate(() => Reflect.get(window, '__addressSeenByAnalytics')))
    .toMatch(/\/ko\/spine$/);
});

test('a link opened in the same tab is cleared before other address listeners run', async ({
  page,
}) => {
  await page.goto('/ko/spine');
  await expect(page.getByText('313.9 × 216.0 mm')).toBeVisible();
  await page.evaluate(() => {
    window.addEventListener('popstate', () => Reflect.set(window, '__seen', location.href));
    location.hash = '#book=1&bleed=5';
  });
  await expect(page.getByText('317.9 × 220.0 mm')).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, '__seen'))).toMatch(/\/ko\/spine$/);
});

test('the cover file can be chosen with the keyboard alone', async ({ page }) => {
  await page.goto('/ko/spine');
  const t = ko.calc.spine;
  await page.getByRole('link', { name: t.sourceName }).focus();
  await page.keyboard.press('Tab');
  await expect(fileInput(page, t.interior.title)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(fileInput(page, t.check.title)).toBeFocused();
  const choosing = page.waitForEvent('filechooser');
  await page.keyboard.press('Space');
  await choosing;
});
