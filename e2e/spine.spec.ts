import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const pages = [
  {
    path: '/ko/spine',
    paper: '내지 종이',
    binding: '제본 방식',
    flap: '날개 폭',
    noSpine: '책등 없음',
  },
  {
    path: '/en/spine',
    paper: 'Interior paper',
    binding: 'Binding type',
    flap: 'Flap width',
    noSpine: 'No spine',
  },
];

for (const { path, paper, binding, flap, noSpine } of pages) {
  test(`${path} sizes the spine and cover on a 320px screen`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(path);
    await expect(
      page.getByText('11.9 mm', { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    await expect(page.getByText('313.9 × 216.0 mm')).toBeVisible();

    await page.getByLabel(paper).focus();
    await page.getByLabel(paper).selectOption('art-100');
    await expect(page.getByText('8.6 mm', { exact: true }).filter({ visible: true })).toBeVisible();

    await page.getByLabel(flap).fill('90');
    await expect(page.getByText('490.6 × 216.0 mm')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id} (${v.nodes.length})`)).toEqual([]);

    await page.getByLabel(binding).selectOption('saddle');
    await expect(page.getByText(noSpine, { exact: true })).toBeVisible();
  });
}
