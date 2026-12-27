import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PDFDocument } from 'pdf-lib';
import { en } from '../src/i18n/dictionaries/en';
import { ko } from '../src/i18n/dictionaries/ko';

const mm = (n: number) => (n * 72) / 25.4;
async function pdf(pages: number, width: number, height: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([mm(width), mm(height)]);
  return Buffer.from(await doc.save());
}
async function choose(page: Page, card: string, name: string, buffer: Buffer) {
  await page
    .getByRole('region', { name: card })
    .locator('input[type="file"]')
    .setInputFiles({ name, mimeType: 'application/pdf', buffer });
  await expect(page.getByRole('region', { name: card }).getByText(name)).toBeVisible();
}

/** Stands in for the print window, which a headless browser does not open. */
const stubPrint = (page: Page) => page.addInitScript(() => (window.print = () => {}));

const LONG = `${'고객이름-두번째판-최종수정본-'.repeat(12)}.pdf`;

for (const [locale, dict] of [
  ['ko', ko],
  ['en', en],
] as const) {
  const t = dict.calc.spine;
  const f = t.final;

  for (const binding of ['perfect', 'saddle', 'case'] as const) {
    test(`/${locale}/spine prints the ${binding} checklist alone on one A4 sheet`, async ({
      page,
    }) => {
      await stubPrint(page);
      await page.goto(`/${locale}/spine`);
      await page.getByLabel(t.binding, { exact: true }).selectOption(binding);
      // The longest details: wrong page count, too little bleed, and long file names.
      await page.getByLabel(t.pages, { exact: true }).fill('202');
      await choose(page, t.interior.title, LONG, await pdf(4, 210, 297));
      if (binding !== 'case') await choose(page, t.check.title, LONG, await pdf(3, 300, 216));
      const list = page.getByRole('region', { name: f.title });
      await list.getByRole('checkbox').first().check();
      await list.getByRole('button', { name: f.print }).click();

      const sheet = page.locator('.print-sheet');
      await expect(sheet).toBeHidden();
      const printed = await PDFDocument.load(await page.pdf({ preferCSSPageSize: true }));
      expect(printed.getPageCount()).toBe(1);
      const size = printed.getPage(0).getSize();
      expect(size.width).toBeCloseTo(mm(210), -1);
      expect(size.height).toBeCloseTo(mm(297), -1);

      await page.emulateMedia({ media: 'print' });
      await expect(sheet.getByText(f.scope)).toBeVisible();
      await expect(page.locator('header').first()).toBeHidden();
      await expect(page.locator('main')).toBeHidden();
      await expect(page.locator('footer').first()).toBeHidden();
    });
  }

  test(`/${locale}/spine checklist works with the keyboard on a 320px screen`, async ({ page }) => {
    await stubPrint(page);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(`/${locale}/spine`);
    await page.getByLabel(t.printerSpine, { exact: true }).fill('13.4');
    await page.getByLabel(t.pages, { exact: true }).fill('204');
    const list = page.getByRole('region', { name: f.title });
    await expect(list.getByText(f.spineStale)).toBeVisible();
    await expect(list.getByText(f.remaining.replace('{n}', '10'))).toBeVisible();
    await list.getByRole('button', { name: f.confirmSpine }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await expect(list.getByRole('checkbox', { name: f.manual.bleed })).toBeChecked();
    await expect(list.getByText(f.remaining.replace('{n}', '8'))).toBeVisible();
    await page.getByLabel(t.size, { exact: true }).selectOption('B5');
    await expect(list.getByText(f.cleared.book)).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id} (${v.nodes.length})`)).toEqual([]);
  });
}

test('the page prints as usual when the checklist was not asked for', async ({ page }) => {
  await stubPrint(page);
  await page.goto('/ko/spine');
  const f = ko.calc.spine.final;
  await page.getByRole('button', { name: f.print }).click();
  await expect(page.locator('.print-sheet')).toHaveCount(1);
  await page.keyboard.press('Shift');
  await expect(page.locator('.print-sheet')).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
