import { test } from '@playwright/test';
import {
  createAdultStudentViaUi,
  createClassViaUi,
  createNoticeViaUi,
  loginAsCoord,
  uniqueTag,
} from './helpers';

/**
 * Carga leve via UI: vários workers preenchem formulários em paralelo
 * e validam persistência (helpers conferem via API da sessão).
 */
const LOOPS = Number(process.env.UI_LOAD_LOOPS ?? '2');

for (let i = 0; i < LOOPS; i++) {
  test(`worker form fill loop ${i + 1}`, async ({ page }, testInfo) => {
    const tag = uniqueTag(`load-w${testInfo.workerIndex}-l${i}`);
    await loginAsCoord(page);
    await createClassViaUi(page, tag);
    await createAdultStudentViaUi(page, tag);
    await createNoticeViaUi(page, tag);
  });
}
