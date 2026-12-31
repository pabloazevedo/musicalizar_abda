import { expect, test, type Page } from '@playwright/test';
import { loginAsCoord } from './helpers';

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return {
      scrollWidth: Math.max(doc.scrollWidth, body.scrollWidth),
      clientWidth: doc.clientWidth,
      overflowPx: Math.max(doc.scrollWidth, body.scrollWidth) - doc.clientWidth,
    };
  });
  expect(overflow.overflowPx, JSON.stringify(overflow)).toBeLessThanOrEqual(8);
}

test('login + rotas principais sem overflow horizontal', async ({ page }, testInfo) => {
  testInfo.annotations.push({
    type: 'device',
    description: `${testInfo.project.name} ${page.viewportSize()?.width}x${page.viewportSize()?.height}`,
  });

  await loginAsCoord(page);
  await expect(page).toHaveURL(/\/turmas/);
  await assertNoHorizontalOverflow(page);

  // Menu hamburger (drawer) no mobile
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  await expect(page.getByRole('link', { name: 'Alunos' }).last()).toBeVisible();
  await page.getByRole('link', { name: 'Alunos' }).last().click();
  await expect(page).toHaveURL(/\/alunos/);
  await assertNoHorizontalOverflow(page);

  for (const path of ['/avisos', '/professores', '/professores/novo', '/configuracoes', '/prestacao-contas', '/alunos/novo'] as const) {
    await page.goto(path);
    await expect(page.locator('.abda-page, .abda-shell-content').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
  }

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await assertNoHorizontalOverflow(page);
});
