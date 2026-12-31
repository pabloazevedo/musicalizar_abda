import { ApiOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons';
import { Alert, Button, Input, Tag, message } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type WhatsAppSettings, type WhatsAppTestResult } from '../../api/client';
import { formatPhone, isValidMobile, phoneToE164 } from '../../utils/brFormats';
import { channelStatus, errorText, formatDateTime } from './whatsappForm';

type Props = {
  settings: WhatsAppSettings;
  dirty: boolean;
  onChange: (settings: WhatsAppSettings) => void;
};

export function WhatsAppStatus({ settings, dirty, onChange }: Props) {
  const [busy, setBusy] = useState<'check' | 'send' | 'refresh' | null>(null);
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState<WhatsAppTestResult | null>(null);

  const status = channelStatus(settings);
  const { queue, lastCheck } = settings;
  const hasCredentials = settings.hasAccessToken && !!settings.phoneNumberId;
  const missingTemplate = settings.messageFormat === 'template' && !settings.templateName;
  const blocked = !hasCredentials || dirty || busy !== null;

  const run = async (kind: 'check' | 'send' | 'refresh', action: () => Promise<void>) => {
    setBusy(kind);
    try {
      await action();
    } catch (e) {
      message.error(errorText(e, 'Não foi possível concluir. Tente de novo.'));
    } finally {
      setBusy(null);
    }
  };

  const sendTest = () =>
    run('send', async () => {
      setResult(null);
      setResult(await api.sendWhatsAppTest(phoneToE164(phone)));
    });

  return (
    <aside className="abda-surface-panel abda-teacher-aside abda-settings-aside" aria-label="Situação do WhatsApp">
      <h2>Situação atual</h2>
      <Tag color={status.color}>{status.label}</Tag>
      {settings.updatedAt && (
        <p>
          Alterado {settings.updatedBy ? `por ${settings.updatedBy} ` : ''}em {formatDateTime(settings.updatedAt)}.
        </p>
      )}
      {settings.source === 'env' && <p>Usando a configuração definida no servidor.</p>}

      <h2>Testar conexão</h2>
      {!hasCredentials && <p>Salve o ID do número e o token para testar.</p>}
      {hasCredentials && dirty && <p>Salve ou descarte as alterações antes de testar.</p>}
      {hasCredentials && (
        <div className="abda-settings-tests">
          {lastCheck && (
            <Alert
              type={lastCheck.ok ? 'success' : 'error'}
              showIcon
              message={lastCheck.ok ? 'Conectado' : 'Falha na conexão'}
              description={
                <>
                  {lastCheck.detail}
                  <small>Verificado em {formatDateTime(lastCheck.at)}</small>
                </>
              }
            />
          )}
          <Button
            block
            icon={<ApiOutlined />}
            loading={busy === 'check'}
            disabled={blocked && busy !== 'check'}
            onClick={() => run('check', async () => onChange(await api.checkWhatsApp()))}
          >
            Testar conexão
          </Button>

          <label htmlFor="whatsapp-test-phone">Enviar mensagem de teste para</label>
          <Input
            id="whatsapp-test-phone"
            inputMode="tel"
            placeholder="(11) 98765-4321"
            value={phone}
            disabled={!hasCredentials || dirty}
            onChange={(e) => setPhone(formatPhone(e.target.value))}
          />
          {missingTemplate && <p>Salve o nome do modelo para enviar um teste.</p>}
          <Button
            block
            icon={<SendOutlined />}
            loading={busy === 'send'}
            disabled={busy !== 'send' && (blocked || missingTemplate || !isValidMobile(phone))}
            onClick={sendTest}
          >
            Enviar teste
          </Button>
          {result && <Alert type={result.ok ? 'success' : 'error'} showIcon message={result.detail} />}
          <small>O teste envia uma mensagem real, mesmo em modo simulação ou com o envio pausado.</small>
        </div>
      )}

      <div className="abda-settings-aside__head">
        <h2>Fila de avisos</h2>
        <Button
          type="text"
          size="small"
          icon={<ReloadOutlined />}
          aria-label="Atualizar fila"
          loading={busy === 'refresh'}
          onClick={() => run('refresh', async () => onChange(await api.getWhatsAppSettings()))}
        />
      </div>
      <dl className="abda-settings-stats">
        <div>
          <dt>Na fila</dt>
          <dd>{queue.pending}</dd>
        </div>
        <div>
          <dt>Enviadas</dt>
          <dd>{queue.sentLast7Days}</dd>
        </div>
        <div>
          <dt>Falhas</dt>
          <dd>{queue.failedLast7Days}</dd>
        </div>
      </dl>
      <small>Enviadas e falhas nos últimos 7 dias.</small>
      {queue.lastError && (
        <Alert
          type="error"
          message={`Último erro · ${formatDateTime(queue.lastError.at)}`}
          description={queue.lastError.message}
        />
      )}
      <p>
        <Link to="/avisos">Ir para Avisos</Link>
      </p>
    </aside>
  );
}
