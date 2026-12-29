import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PDFDocument } from 'pdf-lib';
import { en } from '../src/i18n/dictionaries/en';
import { ko } from '../src/i18n/dictionaries/ko';

const mm = (n: number) => (n * 72) / 25.4;

/** A book interior with bleed, and its cover left in as the first and last page. */
async function interiorPdf(pages: number) {
  const doc = await PDFDocument.create();
  doc.addPage([mm(210), mm(297)]);
  for (let i = 0; i < pages; i++) doc.addPage([mm(154), mm(216)]);
  doc.addPage([mm(210), mm(297)]);
  return Buffer.from(await doc.save());
}

for (const [locale, dict] of [
  ['ko', ko],
  ['en', en],
] as const) {
  const t = dict.calc.spine;

  test(`/${locale}/spine checks an interior, its blank pages and other papers on a 320px screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(`/${locale}/spine`);
    const pages = page.getByLabel(t.pages, { exact: true });
    const card = page.getByRole('region', { name: t.interior.title });
    await card.locator('input[type="file"]').setInputFiles({
      name: 'interior.pdf',
      mimeType: 'application/pdf',
      buffer: await interiorPdf(200),
    });
    await expect(card.getByText(t.interior.coverLikely)).toBeVisible();
    await expect(card.getByText(t.interior.pages.replace('{pages}', '1, 202'))).toBeVisible();

    await card.getByRole('button', { name: t.interior.apply }).click();
    await expect(pages).toHaveValue('202');
    await page.getByRole('button', { name: t.fit.apply.replace('{total}', '204') }).click();
    await expect(pages).toHaveValue('204');
    await expect(
      page.getByText('12.1 mm', { exact: true }).filter({ visible: true }),
    ).toBeVisible();

    await page.getByText(t.compare.title).click();
    await page.getByRole('radio', { name: new RegExp(`${t.papers.cream} 100g`) }).focus();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByLabel(t.paper, { exact: true })).toHaveValue('cream-80');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id} (${v.nodes.length})`)).toEqual([]);
  });
}

test('the spine page loads the PDF code only when a file is chosen', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', async (response) => {
    if (!response.url().includes('/_next/static/') || !response.url().endsWith('.js')) return;
    if ((await response.text()).includes('PDFDocument')) scripts.push(response.url());
  });
  await page.goto('/ko/spine', { waitUntil: 'networkidle' });
  const before = scripts.length;
  await page
    .getByRole('region', { name: ko.calc.spine.interior.title })
    .locator('input[type="file"]')
    .setInputFiles({
      name: 'interior.pdf',
      mimeType: 'application/pdf',
      buffer: await interiorPdf(4),
    });
  await expect(page.getByText(ko.calc.spine.interior.coverLikely)).toBeVisible();
  await expect.poll(() => scripts.length).toBeGreaterThan(before);
});
