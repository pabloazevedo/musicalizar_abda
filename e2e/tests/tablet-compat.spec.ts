import { expect, test, type Page } from '@playwright/test';
import { loginAsCoord } from './helpers';

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return Math.max(doc.scrollWidth, body.scrollWidth) - doc.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(8);
}

async function smokeRoutes(page: Page) {
  await loginAsCoord(page);
  await expect(page).toHaveURL(/\/turmas/);
  await assertNoHorizontalOverflow(page);

  for (const path of ['/alunos', '/avisos', '/professores', '/professores/novo', '/configuracoes', '/prestacao-contas', '/alunos/novo'] as const) {
    await page.goto(path);
    await expect(page.locator('.abda-page, .abda-shell-content').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
  }
}

test('tablet: navegação e sem overflow horizontal', async ({ page }, testInfo) => {
  const vp = page.viewportSize();
  testInfo.annotations.push({
    type: 'device',
    description: `${testInfo.project.name} ${vp?.width}x${vp?.height}`,
  });

  await smokeRoutes(page);

  // Abaixo de lg (992): hamburger; acima: sider desktop
  const width = vp?.width ?? 0;
  if (width < 992) {
    await page.goto('/turmas');
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await expect(page.getByRole('link', { name: 'Avisos' }).last()).toBeVisible();
    await page.keyboard.press('Escape');
  } else {
    await expect(page.getByRole('button', { name: 'Abrir menu' })).toHaveCount(0);
    await expect(page.locator('.abda-shell-sider').getByRole('link', { name: 'Turmas' })).toBeVisible();
  }
});
