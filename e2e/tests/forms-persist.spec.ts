import { expect, test } from '@playwright/test';
import {
  configureWhatsAppViaUi,
  createAdultStudentViaUi,
  createAndEditTeacherViaUi,
  createClassViaUi,
  createNoticeViaUi,
  createServicePauseViaUi,
  expectClassPersisted,
  expectStudentPersisted,
  loginAsCoord,
  uniqueTag,
} from './helpers';

test.describe.configure({ mode: 'serial' });

test.describe('Preenchimento via interface + persistência', () => {
  const tag = uniqueTag('persist');

  test.beforeEach(async ({ page }) => {
    await loginAsCoord(page);
  });

  test('cria turma pelo formulário da UI e persiste na lista', async ({ page }) => {
    const className = await createClassViaUi(page, tag);
    await expectClassPersisted(page, className);
  });

  test('preenche ficha de aluno adulto e reaparece após reload', async ({ page }) => {
    const { name } = await createAdultStudentViaUi(page, tag);
    await page.reload();
    await expectStudentPersisted(page, name);
  });

  test('envia aviso pela UI e mostra fila do último aviso', async ({ page }) => {
    const title = await createNoticeViaUi(page, tag);
    await expect(page.getByText(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeVisible();
  });

  test('registra pausa de serviço pela UI e persiste na tabela', async ({ page }) => {
    await createClassViaUi(page, `${tag}-pause`);
    const pauseName = await createServicePauseViaUi(page, tag);
    await page.reload();
    await page.getByRole('tab', { name: 'Pausas de serviço' }).click();
    await expect(page.getByText(pauseName, { exact: true })).toBeVisible({ timeout: 15_000 });
  });

  test('cadastra, edita e desativa professor transferindo a turma', async ({ page }) => {
    await createAndEditTeacherViaUi(page, tag);
  });

  test('configura o WhatsApp e reflete a pausa na tela de avisos', async ({ page }) => {
    await configureWhatsAppViaUi(page);
  });
});
