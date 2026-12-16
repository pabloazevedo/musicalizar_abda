import { expect, type Page } from '@playwright/test';
import { createHash, randomInt } from 'node:crypto';

export const COORD_EMAIL = process.env.E2E_EMAIL ?? 'coord@musicalizar.abda';
export const COORD_PASSWORD = process.env.E2E_PASSWORD ?? 'Coord123!';

function cpfCheckDigits(base9: string): string {
  const digit = (nums: string) => {
    const total = [...nums].reduce((acc, n, i) => acc + Number(n) * (nums.length + 1 - i), 0);
    const rem = total % 11;
    return rem < 2 ? '0' : String(11 - rem);
  };
  const d1 = digit(base9);
  const d2 = digit(base9 + d1);
  return base9 + d1 + d2;
}

export function uniqueCpf(seed: string): string {
  const n = parseInt(createHash('sha1').update(seed).digest('hex').slice(0, 8), 16) % 1_000_000_000;
  let base = String(n).padStart(9, '0');
  if ([...base].every((c) => c === base[0])) {
    base = String((n + 1) % 1_000_000_000).padStart(9, '0');
  }
  return cpfCheckDigits(base);
}

export function uniqueTag(prefix = 'e2e'): string {
  return `${prefix}-${Date.now().toString(36)}-${randomInt(1e6).toString(36)}`;
}

export async function loginAsCoord(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await page.getByLabel('E-mail').fill(COORD_EMAIL);
  await page.getByLabel('Senha').fill(COORD_PASSWORD);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/\/turmas/, { timeout: 20_000 });
}

/** Ant Design DatePicker com format DD/MM/YYYY */
export async function fillAntDate(page: Page, label: string, ddMmYyyy: string) {
  const field = page.getByLabel(label);
  await field.click();
  await field.fill(ddMmYyyy);
  await page.keyboard.press('Enter');
}

export async function createAdultStudentViaUi(page: Page, tag: string) {
  const cpf = uniqueCpf(`ui-${tag}`);
  const name = `UI Aluno ${tag}`;

  await page.goto('/alunos/novo');
  await expect(page.getByText('Dados do aluno(a)')).toBeVisible();

  await page.getByRole('textbox', { name: 'Nome completo', exact: true }).fill(name);
  await fillAntDate(page, 'Data de nascimento', '15/01/2000');
  await page.locator('#cpf').fill(cpf);
  await page.locator('#phoneE164').fill('+5511976543210');
  await page.locator('#courseOrWorkshop').fill('Teclado');
  await page.locator('#addressStreet').fill('Rua Cacilda Becker');
  await page.locator('#addressNumber').fill('89');
  await page.locator('#cep').fill('06144180');
  await page.locator('#addressNeighborhood').fill('Veloso');
  await page.locator('#addressCity').fill('Osasco');
  await page.locator('#addressUf').fill('SP');

  await page.locator('#lgpdConsent').check({ force: true });
  await page.locator('#enrollmentConsent').check({ force: true });
  // useEffect define SELF para maior de idade; reforça local/assinante
  await page.locator('#consentSignedPlace').fill('Osasco - SP');
  await page.locator('#signerFullName').fill(name);
  await page.locator('#instituteRepresentativeName').fill('Coord Abda');

  const [saveResp] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/students') && r.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Salvar ficha e autorizar estudo' }).click(),
  ]);
  expect(saveResp.ok(), `POST /students -> ${saveResp.status()}`).toBeTruthy();
  await expect(page).toHaveURL(/\/alunos(\?.*)?$/, { timeout: 25_000 });
  await expectStudentPersisted(page, name);

  return { name, cpf };
}

/** Lista paginada na UI — confere persistência via API da sessão. */
export async function expectStudentPersisted(page: Page, fullName: string) {
  const names = await page.evaluate(async () => {
    const token = sessionStorage.getItem('abda_token');
    const res = await fetch('/api/v1/students', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const body = await res.json();
    const items = Array.isArray(body) ? body : (body.data ?? []);
    return (items as { fullName?: string }[]).map((s) => String(s.fullName ?? ''));
  });
  expect(names).toContain(fullName);
}

export async function createClassViaUi(page: Page, tag: string) {
  const className = `UI Turma ${tag}`;
  await page.goto('/turmas/nova');
  await expect(page.getByText('Cadastro da turma')).toBeVisible();
  await page.getByLabel('Nome da turma').fill(className);
  await page.getByLabel('Instrumento / matéria').fill('Violino');
  await page.getByLabel('Horário de início').fill('10:00');
  const [createResp] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/class-groups') && r.request().method() === 'POST' && r.ok(),
    ),
    page.getByRole('button', { name: 'Criar turma' }).click(),
  ]);
  expect(createResp.ok()).toBeTruthy();
  await expect(page).toHaveURL(/\/turmas$/, { timeout: 15_000 });
  await expect(page.locator('.abda-display', { hasText: className })).toBeVisible({
    timeout: 15_000,
  });
  return className;
}

/** Persistência: confere via API autenticada da sessão (Select virtualiza opções). */
export async function expectClassPersisted(page: Page, className: string) {
  await page.goto('/turmas');
  const names = await page.evaluate(async () => {
    const token = sessionStorage.getItem('abda_token');
    const res = await fetch('/api/v1/class-groups', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const body = await res.json();
    const items = Array.isArray(body) ? body : (body.data ?? []);
    return (items as { name?: string }[]).map((g) => String(g.name ?? ''));
  });
  expect(names).toContain(className);
}

export async function createNoticeViaUi(page: Page, tag: string) {
  const title = `UI Aviso ${tag}`;
  await page.goto('/avisos');
  await expect(page.getByText('Novo aviso')).toBeVisible();
  await page.getByLabel('Título').fill(title);
  await page.getByLabel('Mensagem').fill(`Mensagem UI de teste ${tag}`);
  await page.locator('.ant-segmented-item').filter({ hasText: 'Meus alunos' }).click();
  await page.getByRole('button', { name: 'Enviar aviso' }).click();
  await expect(page.getByRole('dialog', { name: 'Enviar este aviso agora?' })).toBeVisible();
  const [noticeResp] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/notices') &&
        r.request().method() === 'POST' &&
        !r.url().includes('/jobs'),
    ),
    page.getByRole('dialog').getByRole('button', { name: 'Enviar', exact: true }).click(),
  ]);
  expect(noticeResp.ok(), `POST /notices -> ${noticeResp.status()}`).toBeTruthy();
  await expect(page.getByText('Fila do último aviso')).toBeVisible({ timeout: 20_000 });
  // título vem concatenado com · destino · N destinatário(s)
  await expect(page.getByText(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeVisible();
  return title;
}

export async function createServicePauseViaUi(page: Page, tag: string) {
  const pauseName = `UI Pausa ${tag}`;
  await page.goto('/prestacao-contas');
  await page.getByRole('tab', { name: 'Pausas de serviço' }).click();
  const panel = page.getByRole('tabpanel', { name: 'Pausas de serviço' });
  await expect(panel.getByText('Nova pausa')).toBeVisible();

  await panel.locator('#name').fill(pauseName);
  // classGroupId já vem com a 1ª turma (initialValues); se vazio, escolhe uma
  const hasClass = await panel.locator('.ant-select-selection-item').count();
  if (!hasClass) {
    await panel.locator('.ant-form-item').filter({ hasText: 'Serviço / turma' }).locator('.ant-select').click();
    await page
      .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      .first()
      .click();
    await page.keyboard.press('Escape');
  }

  const [pauseResp] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/calendar/breaks') && r.request().method() === 'POST',
      { timeout: 20_000 },
    ),
    panel.getByRole('button', { name: 'Registrar pausa' }).click(),
  ]);
  expect(pauseResp.ok(), `POST /calendar/breaks -> ${pauseResp.status()}`).toBeTruthy();
  await expect(panel.getByText(pauseName, { exact: true })).toBeVisible({ timeout: 15_000 });
  return pauseName;
}
