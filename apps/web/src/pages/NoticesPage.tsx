import {
  BellOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  MinusCircleOutlined,
  SendOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  ConfigProvider,
  Form,
  Input,
  Modal,
  Segmented,
  Select,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type NoticeChannel } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { ABDA, readableStatusTheme } from '../theme/abdaTheme';

type Row = Record<string, unknown>;
type Segment = 'CLASS_GROUP' | 'MY_STUDENTS';

type JobStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED';

type LastNotice = {
  id: string;
  title: string;
  segment: Segment;
  classGroupName?: string;
  jobsCreated: number;
};

const BODY_MAX = 900;

const STATUS_META: Record<JobStatus, { color: string; label: string }> = {
  SENT: { color: 'success', label: 'Enviado' },
  FAILED: { color: 'error', label: 'Falhou' },
  SKIPPED: { color: 'default', label: 'Ignorado' },
  SENDING: { color: 'processing', label: 'Enviando' },
  PENDING: { color: 'processing', label: 'Na fila' },
};

function isJobStatus(value: string): value is JobStatus {
  return Object.prototype.hasOwnProperty.call(STATUS_META, value);
}

function statusMeta(status: string): { color: string; label: string } {
  if (isJobStatus(status)) return STATUS_META[status];
  return { color: 'default', label: status };
}

function formatPhone(value: unknown): string {
  const raw = String(value ?? '').replace(/\D/g, '');
  if (raw.length >= 12 && raw.startsWith('55')) {
    const ddd = raw.slice(2, 4);
    const rest = raw.slice(4);
    if (rest.length === 9) {
      return `+55 (${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
    }
    if (rest.length === 8) {
      return `+55 (${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
    }
  }
  return String(value ?? '—');
}

function countByStatus(jobs: Row[]) {
  const counts = { SENT: 0, PENDING: 0, SENDING: 0, FAILED: 0, SKIPPED: 0 };
  for (const job of jobs) {
    const status = String(job.status) as keyof typeof counts;
    if (status in counts) counts[status] += 1;
  }
  return counts;
}

function channelNotice(channel: NoticeChannel): { type: 'info' | 'warning'; text: string } | null {
  if (channel.paused) {
    return { type: 'warning', text: 'O envio de WhatsApp está pausado. Os avisos ficam na fila até a retomada.' };
  }
  switch (channel.mode) {
    case 'fake':
      return { type: 'info', text: 'Modo simulação: os avisos não chegam ao WhatsApp das famílias.' };
    case 'cloud':
      return null;
    default: {
      const unknown: never = channel.mode;
      return unknown;
    }
  }
}

function ChannelBanner({ channel }: { channel: NoticeChannel }) {
  const notice = channelNotice(channel);
  if (!notice) return null;
  return (
    <ConfigProvider theme={readableStatusTheme}>
      <Alert
        type={notice.type}
        showIcon
        className="abda-notices__tip"
        message={
          <>
            {notice.text}
            {api.isStaff && (
              <>
                {' '}
                <Link to="/configuracoes" style={{ textDecoration: 'underline', fontWeight: 600 }}>
                  Configurar WhatsApp
                </Link>
              </>
            )}
          </>
        }
      />
    </ConfigProvider>
  );
}

export function NoticesPage() {
  const [channel, setChannel] = useState<NoticeChannel | null>(null);
  const [form] = Form.useForm<{
    title: string;
    body: string;
    segment: Segment;
    classGroupId?: string;
  }>();
  const [groups, setGroups] = useState<Row[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [jobs, setJobs] = useState<Row[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastNotice, setLastNotice] = useState<LastNotice | null>(null);
  const pollRef = useRef<number | null>(null);

  const segment = Form.useWatch('segment', form) ?? 'CLASS_GROUP';
  const bodyValue = Form.useWatch('body', form) ?? '';

  const loadGroups = useCallback(async () => {
    setGroupsLoading(true);
    try {
      setGroups(await api.listClassGroups());
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao carregar turmas');
    } finally {
      setGroupsLoading(false);
    }
  }, []);

  const refreshJobs = useCallback(async (noticeId: string, silent = false) => {
    if (!silent) setJobsLoading(true);
    try {
      setJobs(await api.noticeJobs(noticeId));
    } catch (e) {
      if (!silent) {
        message.error(e instanceof Error ? e.message : 'Erro ao carregar fila');
      }
    } finally {
      if (!silent) setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGroups();
    api.noticeChannel().then(setChannel, () => setChannel(null));
  }, [loadGroups]);

  useEffect(() => {
    if (segment === 'MY_STUDENTS') {
      form.setFieldValue('classGroupId', undefined);
    }
  }, [segment, form]);

  const counts = useMemo(() => countByStatus(jobs), [jobs]);
  const inFlight = counts.PENDING + counts.SENDING;

  useEffect(() => {
    if (!lastNotice || inFlight === 0) {
      if (pollRef.current != null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }
    pollRef.current = window.setInterval(() => {
      void refreshJobs(lastNotice.id, true);
    }, 2500);
    return () => {
      if (pollRef.current != null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [lastNotice, inFlight, refreshJobs]);

  const destinationLabel =
    lastNotice?.segment === 'MY_STUDENTS'
      ? 'Meus alunos'
      : lastNotice?.classGroupName
        ? `Turma · ${lastNotice.classGroupName}`
        : 'Turma específica';

  const onSubmit = async (values: {
    title: string;
    body: string;
    segment: Segment;
    classGroupId?: string;
  }) => {
    setSubmitting(true);
    try {
      const payload: Row = {
        title: values.title.trim(),
        body: values.body.trim(),
        segment: values.segment,
      };
      if (values.segment === 'CLASS_GROUP' && values.classGroupId) {
        payload.classGroupId = values.classGroupId;
      }
      const data = await api.createNotice(payload);
      const noticeId = String(data.id);
      const groupName =
        values.segment === 'CLASS_GROUP'
          ? String(groups.find((g) => String(g.id) === values.classGroupId)?.name ?? '')
          : undefined;
      setLastNotice({
        id: noticeId,
        title: String(data.title ?? values.title),
        segment: values.segment,
        classGroupName: groupName || undefined,
        jobsCreated: Number(data.jobsCreated ?? 0),
      });
      await refreshJobs(noticeId);
      message.success(
        Number(data.jobsCreated ?? 0) > 0
          ? `Aviso na fila · ${String(data.jobsCreated)} destinatário(s)`
          : 'Aviso criado, sem destinatários elegíveis',
      );
      form.resetFields();
      form.setFieldsValue({ segment: 'CLASS_GROUP' });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Não foi possível enviar o aviso');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="abda-page abda-notices">
      <PageHeader
        title="Avisos"
        subtitle="Envie lembretes e comunicados por WhatsApp para uma turma ou para os alunos do seu escopo."
      />

      {channel && <ChannelBanner channel={channel} />}

      <div className="abda-notices__layout">
        <section className="abda-surface-panel abda-notices__compose">
          <div className="abda-notices__section-head">
            <Typography.Title level={4} className="abda-notices__section-title">
              Novo aviso
            </Typography.Title>
            <Typography.Text type="secondary">
              A mensagem entra na fila e o worker envia em seguida.
            </Typography.Text>
          </div>

          <Alert
            type="info"
            showIcon
            className="abda-notices__tip"
            message="Só recebe quem tem WhatsApp com opt-in. Sem opt-in, o envio fica como Ignorado."
          />

          <Form
            form={form}
            layout="vertical"
            requiredMark={false}
            initialValues={{ segment: 'CLASS_GROUP' as Segment }}
          >
            <Form.Item
              name="title"
              label="Título"
              rules={[
                { required: true, message: 'Informe um título' },
                { max: 120, message: 'Máximo de 120 caracteres' },
              ]}
            >
              <Input size="large" placeholder="Ex.: Recital de junho" maxLength={120} showCount />
            </Form.Item>

            <Form.Item
              name="body"
              label="Mensagem"
              rules={[
                { required: true, message: 'Escreva a mensagem' },
                { max: BODY_MAX, message: `Máximo de ${BODY_MAX} caracteres` },
              ]}
              extra={
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Texto enviado no WhatsApp · {String(bodyValue).length}/{BODY_MAX}
                </Typography.Text>
              }
            >
              <Input.TextArea
                rows={5}
                placeholder="Olá! Lembrete do recital dia 20/06 às 19h."
                maxLength={BODY_MAX}
                showCount={false}
              />
            </Form.Item>

            <Form.Item name="segment" label="Destino" rules={[{ required: true }]}>
              <Segmented
                block
                options={[
                  { value: 'CLASS_GROUP', label: 'Turma específica' },
                  { value: 'MY_STUDENTS', label: 'Meus alunos' },
                ]}
              />
            </Form.Item>

            {segment === 'CLASS_GROUP' ? (
              <Form.Item
                name="classGroupId"
                label="Turma"
                rules={[{ required: true, message: 'Escolha a turma' }]}
              >
                <Select
                  size="large"
                  loading={groupsLoading}
                  placeholder={
                    groupsLoading
                      ? 'Carregando turmas…'
                      : groups.length === 0
                        ? 'Nenhuma turma disponível'
                        : 'Escolha a turma'
                  }
                  disabled={!groupsLoading && groups.length === 0}
                  options={groups.map((g) => ({
                    value: String(g.id),
                    label: g.instrumentOrSubject
                      ? `${String(g.name)} · ${String(g.instrumentOrSubject)}`
                      : String(g.name),
                  }))}
                  notFoundContent="Nenhuma turma no seu escopo"
                />
              </Form.Item>
            ) : (
              <Alert
                type="warning"
                showIcon
                className="abda-notices__tip"
                message="Serão incluídos os alunos vinculados a você (com opt-in de WhatsApp)."
              />
            )}

            <div className="abda-notices__actions">
              <Button
                type="primary"
                size="large"
                icon={<SendOutlined />}
                loading={submitting}
                disabled={segment === 'CLASS_GROUP' && !groupsLoading && groups.length === 0}
                onClick={async () => {
                  try {
                    const values = await form.validateFields();
                    Modal.confirm({
                      title: 'Enviar este aviso agora?',
                      content:
                        (channel && channelNotice(channel)?.text) ??
                        'Os destinatários elegíveis entram na fila de WhatsApp.',
                      okText: 'Enviar',
                      cancelText: 'Revisar',
                      onOk: () => onSubmit(values),
                    });
                  } catch {
                    /* validação do formulário */
                  }
                }}
              >
                Enviar aviso
              </Button>
            </div>
          </Form>
        </section>

        <section className="abda-notices__delivery">
          {!lastNotice ? (
            <EmptyState
              icon={<BellOutlined />}
              title="Nenhum envio nesta sessão"
              description="Monte o aviso ao lado. Depois do envio, o status de cada WhatsApp aparece aqui."
            />
          ) : (
            <div className="abda-surface-panel abda-notices__jobs">
              <div className="abda-notices__section-head">
                <div>
                  <Typography.Title level={4} className="abda-notices__section-title">
                    Fila do último aviso
                  </Typography.Title>
                  <Typography.Text type="secondary">
                    {lastNotice.title}
                    <span className="abda-notices__meta-sep">·</span>
                    {destinationLabel}
                    <span className="abda-notices__meta-sep">·</span>
                    {lastNotice.jobsCreated} destinatário(s)
                  </Typography.Text>
                </div>
                <Button
                  onClick={() => void refreshJobs(lastNotice.id)}
                  loading={jobsLoading}
                  disabled={jobsLoading}
                >
                  Atualizar
                </Button>
              </div>

              <div className="abda-notices__stats">
                <Tag icon={<CheckCircleOutlined />} color="success">
                  {counts.SENT} enviado{counts.SENT === 1 ? '' : 's'}
                </Tag>
                <Tag icon={<ClockCircleOutlined />} color="processing">
                  {inFlight} na fila
                </Tag>
                <Tag icon={<CloseCircleOutlined />} color="error">
                  {counts.FAILED} falha{counts.FAILED === 1 ? '' : 's'}
                </Tag>
                <Tag icon={<MinusCircleOutlined />}>
                  {counts.SKIPPED} ignorado{counts.SKIPPED === 1 ? '' : 's'}
                </Tag>
              </div>

              {inFlight > 0 && (
                <Alert
                  type="info"
                  showIcon
                  className="abda-notices__tip"
                  message="Atualizando automaticamente enquanto houver envios na fila."
                />
              )}

              <Table
                size="middle"
                loading={jobsLoading}
                rowKey={(r) => String(r.id)}
                dataSource={jobs}
                pagination={jobs.length > 8 ? { pageSize: 8, showSizeChanger: false } : false}
                locale={{ emptyText: 'Nenhum job gerado para este aviso.' }}
                columns={[
                  {
                    title: 'Telefone',
                    dataIndex: 'toPhoneE164',
                    render: (v: string) => (
                      <Typography.Text style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {formatPhone(v)}
                      </Typography.Text>
                    ),
                  },
                  {
                    title: 'Status',
                    dataIndex: 'status',
                    width: 130,
                    render: (s: string) => {
                      const meta = statusMeta(s);
                      return <Tag color={meta.color}>{meta.label}</Tag>;
                    },
                  },
                  {
                    title: 'Tentativas',
                    dataIndex: 'attempts',
                    width: 100,
                    align: 'center',
                  },
                  {
                    title: 'Detalhe',
                    dataIndex: 'lastError',
                    ellipsis: true,
                    render: (err: string | null, row) => {
                      if (row.status === 'SKIPPED') {
                        return (
                          <Typography.Text type="secondary" title={err ?? undefined}>
                            {err ?? 'Sem opt-in'}
                          </Typography.Text>
                        );
                      }
                      if (err) {
                        return (
                          <Typography.Text type="danger" title={err}>
                            {err}
                          </Typography.Text>
                        );
                      }
                      return <Typography.Text type="secondary">—</Typography.Text>;
                    },
                  },
                ]}
              />
            </div>
          )}
        </section>
      </div>

      <style>{`
        .abda-notices__layout {
          display: grid;
          grid-template-columns: minmax(320px, 440px) minmax(0, 1fr);
          gap: 16px;
          align-items: start;
        }
        .abda-notices__section-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 14px;
          flex-wrap: wrap;
        }
        .abda-notices__section-title {
          margin: 0 0 4px !important;
          color: ${ABDA.primary} !important;
          font-size: 1.05rem !important;
        }
        .abda-notices__tip {
          margin-bottom: 16px;
        }
        .abda-notices__actions {
          display: flex;
          justify-content: flex-end;
          margin-top: 4px;
        }
        .abda-notices__stats {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 12px;
        }
        .abda-notices__meta-sep {
          margin: 0 6px;
          opacity: 0.45;
        }
        @media (max-width: 960px) {
          .abda-notices__layout {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
