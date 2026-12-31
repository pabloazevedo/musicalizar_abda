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
  const channel = await apiCall<{ mode: string; paused: boolean }>(page, 'GET', '/notices/channel');
  expect(channel, 'O teste de avisos só roda com o WhatsApp em simulação e a fila ativa').toEqual({
    mode: 'fake',
    paused: false,
  });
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

export async function apiCall<T>(page: Page, method: string, path: string, body?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, path, body }) => {
      const token = sessionStorage.getItem('abda_token');
      const res = await fetch(`/api/v1${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}`);
      return (await res.json()).data;
    },
    { method, path, body },
  );
}

export async function createAndEditTeacherViaUi(page: Page, tag: string) {
  const name = `UI Prof ${tag}`;
  const email = `${tag}@abda.org`;
  const cpf = uniqueCpf(`teacher-${tag}`);
  const form = page.locator('form');
  const findRow = async (text: string) => {
    await expect(page).toHaveURL(/\/professores$/);
    await page.getByLabel('Buscar professor').fill(text);
    return page.getByRole('row').filter({ hasText: text });
  };

  await page.goto('/professores');
  await page.getByRole('button', { name: 'Novo professor' }).click();
  await expect(page).toHaveURL(/\/professores\/novo$/);
  await form.getByLabel('Nome completo').fill(name);
  await form.getByLabel('E-mail de acesso').fill(email);
  await form.getByRole('button', { name: 'Gerar senha' }).click();
  await form.getByLabel('CPF').fill('12345678900');
  await form.getByLabel('Celular').fill('11987654321');
  await expect(form.getByText('CPF inválido')).toBeVisible();
  await form.getByLabel('CPF').fill(cpf);
  await expect(form.getByLabel('Celular')).toHaveValue('(11) 98765-4321');
  await expect(form.getByText('Tudo pronto para cadastrar')).toBeVisible();
  const [created] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/teachers') && r.request().method() === 'POST'),
    form.getByRole('button', { name: 'Cadastrar professor' }).click(),
  ]);
  expect(created.status()).toBe(201);
  const teacherId = (await created.json()).data.id as string;
  await expect(page).toHaveURL(/\/professores$/);

  const group = await apiCall<{ id: string }>(page, 'POST', '/class-groups', {
    name: `UI Turma ${tag}-prof`,
    instrumentOrSubject: 'Flauta',
    teacherId,
  });

  const edited = `${name} editado`;
  await (await findRow(name)).getByRole('button', { name: `Editar ${name}` }).click();
  await expect(page).toHaveURL(new RegExp(`/professores/${teacherId}/editar$`));
  await expect(form.getByLabel('E-mail de acesso')).toBeDisabled();
  await expect(form.getByLabel('CPF')).toHaveCount(0);
  await expect(form.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();
  await form.getByLabel('Nome completo').fill(edited);
  await form.getByRole('button', { name: 'Cancelar' }).click();
  await expect(form.getByText('Sair sem salvar?')).toBeVisible();
  await form.getByRole('button', { name: 'Continuar editando' }).click();

  await form.getByRole('button', { name: 'Revelar dados' }).click();
  await expect(form.getByLabel('CPF')).toHaveValue(cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'));
  await form.getByLabel('Celular').fill('11912345678');
  await form.getByRole('button', { name: /Adicionar endereço/ }).click();
  await form.getByLabel('CEP').fill('06093000');
  await form.getByRole('button', { name: 'Ocultar' }).click();
  await form.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(form.getByText('Obrigatório no endereço').first()).toBeVisible();
  await form.getByLabel('Logradouro').fill('Rua A');
  await form.getByLabel('Número').fill('100');
  await form.getByLabel('Bairro').fill('Centro');
  await form.getByLabel('Cidade').fill('Osasco');
  await form.getByLabel('UF').fill('SP');
  await form.getByLabel('UF').press('Enter');

  await form.getByRole('switch').click();
  await expect(form.getByText('responsável por 1 turma ativa')).toBeVisible();
  const me = await page.evaluate(() => JSON.parse(sessionStorage.getItem('abda_user') ?? '{}'));
  await form.getByLabel('Transferir turmas para (opcional)').fill(me.displayName);
  await form.getByLabel('Transferir turmas para (opcional)').press('Enter');
  await form.getByRole('button', { name: 'Salvar e desativar' }).click();
  await expect(page).toHaveURL(/\/professores$/);

  await page.reload();
  const row = await findRow(edited);
  await expect(row.getByText('Inativo')).toBeVisible();
  await row.getByRole('button', { name: `Editar ${edited}` }).click();
  await form.getByRole('button', { name: 'Revelar dados' }).click();
  await expect(form.getByLabel('Celular')).toHaveValue('(11) 91234-5678');
  await expect(form.getByLabel('CEP')).toHaveValue('06093-000');
  await expect(form.getByLabel('Cidade')).toHaveValue('Osasco');

  const moved = await apiCall<{ teacherId: string }>(page, 'GET', `/class-groups/${group.id}`);
  expect(moved.teacherId).toBe(me.id);
}

/** Mantém o modo simulação e só grava credenciais fictícias se não houver nenhuma salva. */
export async function configureWhatsAppViaUi(page: Page) {
  type Settings = Record<string, unknown> & { provider: string; hasAccessToken: boolean; sendingEnabled: boolean };
  const path = '/settings/whatsapp';
  const before = await apiCall<Settings>(page, 'GET', path);
  const form = page.locator('form');
  const aside = page.getByRole('complementary', { name: 'Situação do WhatsApp' });

  await page.goto('/configuracoes');
  await expect(form.getByRole('heading', { name: 'Envio de avisos' })).toBeVisible();
  if (before.provider !== 'fake' || before.hasAccessToken || before.phoneNumberId || !before.sendingEnabled) return;

  try {
    await form.getByText('Envio real', { exact: true }).click();
    await form.getByRole('button', { name: 'Salvar configurações' }).click();
    await expect(form.getByText('Informe o ID do número')).toBeVisible();
    await expect(form.getByText('Informe o token de acesso')).toBeVisible();

    await form.getByLabel('ID do número de telefone').fill('1234567890');
    await form.getByLabel('Token de acesso').fill(`${'x'.repeat(24)}4321`);
    await form.getByLabel('Nome do modelo').fill('Aviso Teste');
    await expect(form.getByLabel('Nome do modelo')).toHaveValue('aviso_teste');
    await form.getByRole('button', { name: 'Salvar configurações' }).click();
    await expect(form.getByText('Ativar o envio real?')).toBeVisible();
    await form.getByRole('button', { name: 'Voltar' }).click();

    await form.getByText('Simulação', { exact: true }).click();
    await form.getByRole('switch', { name: 'Fila ativa' }).click();
    await form.getByRole('button', { name: 'Salvar configurações' }).click();
    await expect(form.getByText('final 4321')).toBeVisible();

    await page.reload();
    await expect(form.getByLabel('ID do número de telefone')).toHaveValue('1234567890');
    await expect(form.getByLabel('Token de acesso')).toHaveCount(0);
    await expect(aside.getByText('Envio pausado', { exact: true })).toBeVisible();
    await expect(aside.getByRole('button', { name: /Testar conexão/ })).toBeEnabled();

    await page.goto('/avisos');
    await expect(page.getByText('O envio de WhatsApp está pausado')).toBeVisible();
    await page.getByRole('link', { name: 'Configurar WhatsApp' }).click();

    await form.getByRole('button', { name: 'Remover' }).click();
    await page.getByRole('tooltip').getByRole('button', { name: 'Remover' }).click();
    await expect(form.getByLabel('Token de acesso')).toBeVisible();
  } finally {
    await apiCall(page, 'DELETE', `${path}/token`);
    await apiCall(page, 'PUT', path, before);
  }
}
