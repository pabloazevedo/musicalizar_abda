import { KeyOutlined, LockOutlined, MessageOutlined, SendOutlined } from '@ant-design/icons';
import { Alert, Button, Col, Form, Input, Popconfirm, Radio, Result, Row, Select, Skeleton, Space, Switch, message } from 'antd';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError, api, type WhatsAppSettings } from '../../api/client';
import { onlyDigits } from '../../utils/brFormats';
import { WhatsAppStatus } from './WhatsAppStatus';
import {
  FORMATS,
  LANGUAGES,
  MODES,
  PARAM_OPTIONS,
  errorText,
  templatePreview,
  toFormValues,
  toPayload,
  type WhatsAppFormValues,
} from './whatsappForm';

function Section({ id, icon, title, hint, children }: { id: string; icon: ReactNode; title: string; hint: string; children: ReactNode }) {
  return (
    <section className="abda-surface-panel abda-teacher-section" aria-labelledby={id}>
      <header className="abda-teacher-section__head">
        <span className="abda-teacher-section__icon" aria-hidden>
          {icon}
        </span>
        <div className="abda-teacher-section__copy">
          <h2 id={id}>{title}</h2>
          <p>{hint}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function Choices<T extends string>({ options, ...rest }: { options: { value: T; label: string; description: string }[] }) {
  return (
    <Radio.Group className="abda-role-options" {...rest}>
      {options.map((o) => (
        <Radio key={o.value} value={o.value} className="abda-role-option">
          <strong>{o.label}</strong>
          <span>{o.description}</span>
        </Radio>
      ))}
    </Radio.Group>
  );
}

export function WhatsAppSettingsPanel() {
  const [form] = Form.useForm<WhatsAppFormValues>();
  const [settings, setSettings] = useState<WhatsAppSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [tokenOpen, setTokenOpen] = useState(false);

  const watched = Form.useWatch([], { form, preserve: true }) as WhatsAppFormValues | undefined;
  const saved = settings ? toFormValues(settings) : null;
  const values = watched?.provider ? watched : saved;
  const dirty = !!saved && !!values && JSON.stringify(toPayload(values)) !== JSON.stringify(toPayload(saved));

  const apply = useCallback(
    (next: WhatsAppSettings) => {
      setSettings(next);
      form.resetFields();
      form.setFieldsValue(toFormValues(next));
      setTokenOpen(false);
      setConfirming(false);
      setSaveError(null);
    },
    [form],
  );

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      apply(await api.getWhatsAppSettings());
    } catch (e) {
      setLoadError(errorText(e, 'Não foi possível carregar as configurações.'));
    }
  }, [apply]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (loadError) {
    return (
      <Result
        status="error"
        title="Não foi possível carregar as configurações"
        subTitle={loadError}
        extra={<Button onClick={() => void load()}>Tentar de novo</Button>}
      />
    );
  }
  if (!settings || !values) return <Skeleton active className="abda-surface-panel" />;

  const live = values.provider === 'cloud';
  const activating = live && settings.provider !== 'cloud';
  const resumingLive = live && !activating && values.sendingEnabled && !settings.sendingEnabled;
  const hasStored = settings.hasAccessToken || settings.tokenUnreadable;
  const showTokenInput = !settings.hasAccessToken || tokenOpen;
  const isTemplate = values.messageFormat === 'template';
  const languages = LANGUAGES.some((l) => l.value === values.templateLanguage)
    ? LANGUAGES
    : [...LANGUAGES, { value: values.templateLanguage, label: values.templateLanguage }];

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      apply(await api.saveWhatsAppSettings(toPayload(form.getFieldsValue(true))));
      message.success('Configurações salvas');
    } catch (e) {
      setConfirming(false);
      const fields = e instanceof ApiError ? Object.entries(e.fieldErrors) : [];
      if (fields.length) {
        if (fields.some(([name]) => name === 'accessToken')) setTokenOpen(true);
        form.setFields(fields.map(([name, msg]) => ({ name: name as keyof WhatsAppFormValues, errors: [msg] })));
      }
      setSaveError(fields[0]?.[1] ?? errorText(e, 'Não foi possível salvar.'));
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    try {
      await form.validateFields();
    } catch (e) {
      const first = (e as { errorFields?: { name: (string | number)[] }[] }).errorFields?.[0];
      if (first) form.scrollToField(first.name, { block: 'center', focus: true });
      setSaveError('Revise os campos destacados.');
      return;
    }
    if (activating || resumingLive) setConfirming(true);
    else await save();
  };

  const removeToken = async () => {
    try {
      apply(await api.removeWhatsAppToken());
      message.success('Token removido');
    } catch (e) {
      message.error(errorText(e, 'Não foi possível remover o token.'));
    }
  };

  const pending = settings.queue.pending;
  const confirmText = activating
    ? `${values.sendingEnabled ? 'Os próximos avisos serão enviados de verdade às famílias.' : 'Quando a fila for reativada, os avisos serão enviados de verdade.'}${
        pending ? ` ${pending} mensagem(ns) da fila de simulação serão descartadas.` : ''
      }`
    : `${pending} mensagem(ns) na fila serão enviadas agora.`;

  return (
    <div className="abda-settings-layout">
      <Form<WhatsAppFormValues>
        form={form}
        name="whatsapp"
        layout="vertical"
        requiredMark={false}
        initialValues={saved ?? undefined}
        onFinish={submit}
        onValuesChange={() => {
          setSaveError(null);
          setConfirming(false);
        }}
      >
        <div className="abda-teacher-main">
          <Section
            id="wa-mode"
            icon={<SendOutlined />}
            title="Envio de avisos"
            hint="Escolha se os avisos chegam de verdade ao WhatsApp das famílias."
          >
            <Form.Item name="provider" label="Modo de envio">
              <Choices options={MODES} />
            </Form.Item>
            <div className="abda-setting-row">
              <div>
                <label htmlFor="whatsapp_sendingEnabled">
                  <strong>Fila ativa</strong>
                </label>
                <p>
                  {values.sendingEnabled
                    ? 'Os avisos saem assim que entram na fila.'
                    : 'Pausada. Os novos avisos ficam guardados na fila até você reativar.'}
                </p>
              </div>
              <Form.Item name="sendingEnabled" valuePropName="checked" noStyle>
                <Switch />
              </Form.Item>
            </div>
          </Section>

          <Section
            id="wa-connection"
            icon={<KeyOutlined />}
            title="Conexão com a API do WhatsApp"
            hint="API oficial do WhatsApp Business (Cloud API), da Meta. Você pode salvar e testar antes de ativar o envio real."
          >
            <details className="abda-settings-help" open={!hasStored}>
              <summary>Onde encontro esses dados?</summary>
              <ol>
                <li>
                  Acesse{' '}
                  <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">
                    Meta for Developers
                  </a>{' '}
                  e abra o app do instituto.
                </li>
                <li>Em WhatsApp › Configuração da API, copie a identificação do número de telefone.</li>
                <li>
                  No Gerenciador de Negócios, crie um usuário do sistema e gere um token permanente com as
                  permissões <code>whatsapp_business_messaging</code> e <code>whatsapp_business_management</code>.
                  O token temporário expira em 24 horas.
                </li>
              </ol>
            </details>

            <Row gutter={16}>
              <Col xs={24} md={16}>
                <Form.Item
                  name="phoneNumberId"
                  label="ID do número de telefone"
                  extra="É o código mostrado pela Meta, diferente do número de telefone."
                  normalize={onlyDigits}
                  rules={[
                    { required: live, message: 'Informe o ID do número' },
                    { pattern: /^\d{5,25}$/, message: 'O ID deve ter entre 5 e 25 dígitos' },
                  ]}
                >
                  <Input inputMode="numeric" maxLength={25} placeholder="Ex.: 106540352242922" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item
                  name="apiVersion"
                  label="Versão da API"
                  extra="Mantenha o padrão."
                  rules={[{ required: true, pattern: /^v\d{2}\.0$/, message: 'Use o formato v27.0' }]}
                >
                  <Input placeholder="v27.0" />
                </Form.Item>
              </Col>
            </Row>

            {settings.tokenUnreadable && (
              <Alert
                type="error"
                showIcon
                className="abda-settings-alert"
                message="O token salvo não pode mais ser lido"
                description="A chave de segurança do servidor mudou. Informe o token novamente para retomar os envios."
              />
            )}

            {showTokenInput ? (
              <Form.Item
                name="accessToken"
                label={settings.hasAccessToken ? 'Novo token de acesso' : 'Token de acesso'}
                extra="Guardado com criptografia. Depois de salvo, não pode ser exibido."
                rules={[
                  { required: live && !settings.hasAccessToken, whitespace: true, message: 'Informe o token de acesso' },
                  { pattern: /^\s*[\x21-\x7e]{20,2048}\s*$/, message: 'Cole o token completo, sem espaços' },
                ]}
              >
                <Input.Password autoComplete="new-password" placeholder="Cole o token gerado na Meta" />
              </Form.Item>
            ) : (
              <div className="abda-private">
                <LockOutlined aria-hidden />
                <p>
                  <strong>Token salvo</strong> · final {settings.accessTokenHint}
                </p>
                <Space wrap>
                  <Button onClick={() => setTokenOpen(true)}>Substituir</Button>
                  <Popconfirm
                    title="Remover o token?"
                    description="Os avisos voltam para o modo simulação."
                    okText="Remover"
                    okButtonProps={{ danger: true }}
                    cancelText="Cancelar"
                    onConfirm={removeToken}
                  >
                    <Button danger disabled={dirty}>
                      Remover
                    </Button>
                  </Popconfirm>
                </Space>
              </div>
            )}
          </Section>

          <Section
            id="wa-format"
            icon={<MessageOutlined />}
            title="Formato da mensagem"
            hint="Como o título e o texto do aviso chegam às famílias."
          >
            <Form.Item name="messageFormat" label="Tipo de mensagem">
              <Choices options={FORMATS} />
            </Form.Item>
            {isTemplate ? (
              <>
                <Row gutter={16}>
                  <Col xs={24} md={14}>
                    <Form.Item
                      name="templateName"
                      label="Nome do modelo"
                      normalize={(v: string) => v.toLowerCase().replace(/[\s-]/g, '_')}
                      rules={[
                        { required: live, message: 'Informe o nome do modelo aprovado' },
                        { pattern: /^[a-z0-9_]+$/, message: 'Use apenas letras sem acento, números e _' },
                      ]}
                    >
                      <Input placeholder="Ex.: aviso_instituto" maxLength={512} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={10}>
                    <Form.Item name="templateLanguage" label="Idioma do modelo">
                      <Select options={languages} />
                    </Form.Item>
                  </Col>
                </Row>
                <Form.Item name="templateParams" label="Variáveis do modelo">
                  <Select options={PARAM_OPTIONS} />
                </Form.Item>
                {values.templateParams === 0 && (
                  <Alert
                    type="warning"
                    showIcon
                    className="abda-settings-alert"
                    message="Sem variáveis, o texto escrito no aviso não é enviado. Use só para testes, como o modelo hello_world."
                  />
                )}
                <div className="abda-settings-preview">
                  <strong>Exemplo de modelo para cadastrar na Meta</strong>
                  <blockquote>{templatePreview(values.templateParams)}</blockquote>
                  <small>
                    Use a categoria Utilidade. Quebras de linha do aviso viram “|” dentro das variáveis, por
                    regra da Meta.
                  </small>
                </div>
              </>
            ) : (
              <Alert
                type="warning"
                showIcon
                className="abda-settings-alert"
                message="A maioria das famílias pode não receber"
                description="A Meta só entrega texto livre a quem falou com o instituto nas últimas 24 horas. Para avisos gerais, use um modelo aprovado."
              />
            )}
          </Section>
        </div>

        <div className="abda-form-footer abda-teacher-footer abda-settings-footer">
          {confirming ? (
            <>
              <span role="alert" className="abda-teacher-footer__msg">
                <strong>{activating ? 'Ativar o envio real?' : 'Retomar o envio?'}</strong> {confirmText}
              </span>
              <Space wrap>
                <Button onClick={() => setConfirming(false)} disabled={saving}>
                  Voltar
                </Button>
                <Button type="primary" loading={saving} onClick={() => void save()}>
                  {activating ? 'Ativar envio real' : 'Retomar envio'}
                </Button>
              </Space>
            </>
          ) : (
            <>
              <span role="status" className={`abda-teacher-footer__msg${saveError ? ' is-error' : ''}`}>
                {saveError ?? (dirty ? 'Há alterações não salvas.' : 'Tudo salvo.')}
              </span>
              <Space wrap>
                <Button onClick={() => apply(settings)} disabled={!dirty || saving}>
                  Descartar
                </Button>
                <Button type="primary" htmlType="submit" loading={saving} disabled={!dirty}>
                  Salvar configurações
                </Button>
              </Space>
            </>
          )}
        </div>
      </Form>

      <WhatsAppStatus settings={settings} dirty={dirty} onChange={setSettings} />
    </div>
  );
}
