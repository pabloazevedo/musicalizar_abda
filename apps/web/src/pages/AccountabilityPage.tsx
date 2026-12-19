import { DeleteOutlined, FileProtectOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { DeliveryPanel } from './accountability/DeliveryPanel';
import { IndicatorsPanel } from './accountability/IndicatorsPanel';
import { RetentionPanel } from './accountability/RetentionPanel';
import { TerritoryPanel } from './accountability/TerritoryPanel';

type Row = Record<string, unknown>;

const PAUSE_KIND_OPTS = [
  { value: 'SERVICE_PAUSE', label: 'Pausa de serviço (~15 dias)' },
  { value: 'ACTIVITY_SUSPENSION', label: 'Suspensão de atividades' },
  { value: 'OTHER', label: 'Outra pausa' },
];

type Signing = { configured: boolean; subject?: string | null };

export function AccountabilityPage() {
  const [groups, setGroups] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [signing, setSigning] = useState<Signing>({ configured: false });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [classGroups, signingStatus] = await Promise.all([
        api.listClassGroups(),
        api.signingStatus(),
      ]);
      setGroups(classGroups);
      setSigning(signingStatus as Signing);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load().catch((e: Error) => message.error(e.message));
  }, [load]);

  const groupOptions = groups.map((g) => ({
    value: String(g.id),
    label: `${g.name}${g.instrumentOrSubject ? ` · ${g.instrumentOrSubject}` : ''}`,
  }));

  if (!loading && groups.length === 0) {
    return (
      <div>
        <PageHeader
          title="Prestação de contas"
          subtitle="PDF e CSV gerados a partir das chamadas salvas em Turmas."
        />
        <EmptyState
          icon={<FileProtectOutlined />}
          title="Sem turmas para relatar"
          description="Crie turmas e registre a chamada do dia para gerar os artefatos."
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Prestação de contas"
        subtitle="Indicadores, evidências mensais e pacote de entrega a partir das chamadas (calendário Osasco/SP)."
      />
      <div className="abda-surface-panel">
        <Tabs
          items={[
            {
              key: 'indicators',
              label: 'Indicadores',
              children: <IndicatorsPanel groupOptions={groupOptions} />,
            },
            {
              key: 'evidence',
              label: 'Listas e diários',
              children: (
                <Tabs
                  size="small"
                  items={[
                    {
                      key: 'sheet',
                      label: 'Lista de presença',
                      children: <AttendanceSheetForm groupOptions={groupOptions} signing={signing} />,
                    },
                    {
                      key: 'diary',
                      label: 'Diário de classe',
                      children: <DiaryForm groupOptions={groupOptions} signing={signing} />,
                    },
                    {
                      key: 'csv',
                      label: 'Frequência CSV',
                      children: <AttendanceCsvForm groupOptions={groupOptions} />,
                    },
                  ]}
                />
              ),
            },
            {
              key: 'public',
              label: 'Público e território',
              children: (
                <Tabs
                  size="small"
                  items={[
                    { key: 'served', label: 'Público atendido', children: <ServedPublicPanel /> },
                    { key: 'territory', label: 'Território', children: <TerritoryPanel /> },
                  ]}
                />
              ),
            },
            {
              key: 'delivery',
              label: 'Pacote de entrega',
              children: <DeliveryPanel groupOptions={groupOptions} signing={signing} />,
            },
            {
              key: 'pauses',
              label: 'Pausas de serviço',
              children: <ServicePausesPanel groupOptions={groupOptions} />,
            },
            ...(api.isStaff
              ? [{ key: 'retention', label: 'Retenção', children: <RetentionPanel /> }]
              : []),
          ]}
        />
      </div>
    </div>
  );
}

function SignField({ signing }: { signing: Signing }) {
  if (!signing.configured) return null;
  return (
    <Form.Item name="signed" valuePropName="checked" extra={signing.subject ?? undefined}>
      <Checkbox>Assinar digitalmente (PAdES)</Checkbox>
    </Form.Item>
  );
}

function AttendanceSheetForm({
  groupOptions,
  signing,
}: {
  groupOptions: { value: string; label: string }[];
  signing: Signing;
}) {
  return (
    <Form
      layout="vertical"
      style={{ maxWidth: 420 }}
      initialValues={{ month: dayjs(), classGroupId: groupOptions[0]?.value, signed: signing.configured }}
      onFinish={async (v: { classGroupId: string; month: Dayjs; signed?: boolean }) => {
        try {
          await api.downloadAttendanceSheetPdf({
            classGroupId: v.classGroupId,
            year: v.month.year(),
            month: v.month.month() + 1,
            signed: v.signed,
          });
          message.success('PDF da lista de presença gerado');
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Erro');
        }
      }}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Gera o PDF mensal a partir das chamadas salvas em Turmas → Chamada."
        description="Marca feriados (BR/SP/Osasco) e pausas deste serviço. Legenda: P presente · F falta · A atraso · J justificada."
      />
      <Form.Item name="classGroupId" label="Turma" rules={[{ required: true }]}>
        <Select options={groupOptions} />
      </Form.Item>
      <Form.Item name="month" label="Mês/ano" rules={[{ required: true }]}>
        <DatePicker picker="month" style={{ width: '100%' }} />
      </Form.Item>
      <SignField signing={signing} />
      <Button type="primary" htmlType="submit">
        Baixar lista de presença (PDF)
      </Button>
    </Form>
  );
}

function AttendanceCsvForm({
  groupOptions,
}: {
  groupOptions: { value: string; label: string }[];
}) {
  return (
    <Form
      layout="vertical"
      style={{ maxWidth: 480 }}
      initialValues={{
        range: [dayjs().startOf('month'), dayjs()],
        classGroupId: undefined,
      }}
      onFinish={async (v: { range: [Dayjs, Dayjs]; classGroupId?: string }) => {
        try {
          await api.downloadAttendanceCsv({
            from: v.range[0].format('YYYY-MM-DD'),
            to: v.range[1].format('YYYY-MM-DD'),
            classGroupId: v.classGroupId,
          });
          message.success('CSV de frequência gerado');
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Erro');
        }
      }}
    >
      <Form.Item name="range" label="Período" rules={[{ required: true }]}>
        <DatePicker.RangePicker style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item name="classGroupId" label="Turma (opcional)">
        <Select allowClear placeholder="Todas as turmas do seu escopo" options={groupOptions} />
      </Form.Item>
      <Button type="primary" htmlType="submit">
        Baixar CSV
      </Button>
    </Form>
  );
}

function DiaryForm({
  groupOptions,
  signing,
}: {
  groupOptions: { value: string; label: string }[];
  signing: Signing;
}) {
  return (
    <Form
      layout="vertical"
      style={{ maxWidth: 420 }}
      initialValues={{ month: dayjs(), classGroupId: groupOptions[0]?.value, signed: signing.configured }}
      onFinish={async (v: { classGroupId: string; month: Dayjs; signed?: boolean }) => {
        try {
          await api.downloadClassDiaryPdf({
            classGroupId: v.classGroupId,
            year: v.month.year(),
            month: v.month.month() + 1,
            signed: v.signed,
          });
          message.success('Diário de classe gerado');
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Erro');
        }
      }}
    >
      <Form.Item name="classGroupId" label="Turma" rules={[{ required: true }]}>
        <Select options={groupOptions} />
      </Form.Item>
      <Form.Item name="month" label="Mês/ano" rules={[{ required: true }]}>
        <DatePicker picker="month" style={{ width: '100%' }} />
      </Form.Item>
      <SignField signing={signing} />
      <Button type="primary" htmlType="submit">
        Baixar PDF
      </Button>
    </Form>
  );
}

function ServicePausesPanel({
  groupOptions,
}: {
  groupOptions: { value: string; label: string }[];
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const canEdit = api.isStaff;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.listCalendarBreaks());
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao carregar pausas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groupLabel = (id: unknown) => {
    if (!id) return 'Todos os serviços (excepcional)';
    return groupOptions.find((g) => g.value === String(id))?.label ?? String(id);
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Alert
        type="info"
        showIcon
        message="Não há recesso geral da ONG"
        description="Cadastre pausas por serviço/turma (em geral ~15 dias). Elas aparecem na lista de presença PDF da turma correspondente."
      />

      {canEdit && (
        <Form
          layout="vertical"
          style={{ maxWidth: 560 }}
          initialValues={{
            kind: 'SERVICE_PAUSE',
            classGroupId: groupOptions[0]?.value,
            range: [dayjs(), dayjs().add(14, 'day')],
          }}
          onFinish={async (v: {
            kind: string;
            name: string;
            classGroupId?: string;
            range: [Dayjs, Dayjs];
            notes?: string;
          }) => {
            try {
              await api.createCalendarBreak({
                kind: v.kind,
                name: v.name.trim(),
                classGroupId: v.classGroupId || null,
                startDate: v.range[0].format('YYYY-MM-DD'),
                endDate: v.range[1].format('YYYY-MM-DD'),
                notes: v.notes?.trim() || null,
              });
              message.success('Pausa de serviço registrada');
              await load();
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          <Typography.Title level={5} style={{ marginTop: 0 }}>
            Nova pausa
          </Typography.Title>
          <Form.Item name="name" label="Nome" rules={[{ required: true, message: 'Informe o nome' }]}>
            <Input placeholder="Ex.: Pausa de 15 dias — Violino infantil" maxLength={200} />
          </Form.Item>
          <Form.Item name="kind" label="Tipo" rules={[{ required: true }]}>
            <Select options={PAUSE_KIND_OPTS} />
          </Form.Item>
          <Form.Item
            name="classGroupId"
            label="Serviço / turma"
            rules={[{ required: true, message: 'Vincule a uma turma' }]}
            extra="Pausas são por serviço. Evite pausa global."
          >
            <Select options={groupOptions} placeholder="Turma afetada" />
          </Form.Item>
          <Form.Item
            name="range"
            label="Período"
            rules={[{ required: true }]}
            extra="Sugestão: intervalo de cerca de 15 dias."
          >
            <DatePicker.RangePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="notes" label="Observações">
            <Input.TextArea rows={2} placeholder="Opcional" />
          </Form.Item>
          <Button type="primary" htmlType="submit" icon={<PlusOutlined />}>
            Registrar pausa
          </Button>
        </Form>
      )}

      {!canEdit && (
        <Typography.Text type="secondary">
          Somente coordenação/analista cadastra pausas. Professores visualizam as da sua turma.
        </Typography.Text>
      )}

      <Table
        loading={loading}
        rowKey={(r) => String(r.id)}
        dataSource={rows}
        pagination={{ pageSize: 8 }}
        locale={{ emptyText: 'Nenhuma pausa de serviço cadastrada.' }}
        columns={[
          { title: 'Nome', dataIndex: 'name' },
          {
            title: 'Tipo',
            dataIndex: 'kindLabel',
            width: 180,
            render: (v: string, r) => <Tag>{v || String(r.kind)}</Tag>,
          },
          {
            title: 'Serviço',
            dataIndex: 'classGroupId',
            render: (id: string | null) => groupLabel(id),
          },
          {
            title: 'Período',
            render: (_, r) =>
              `${dayjs(String(r.startDate)).format('DD/MM/YYYY')} – ${dayjs(String(r.endDate)).format('DD/MM/YYYY')}`,
          },
          ...(canEdit
            ? [
                {
                  title: '',
                  key: 'actions',
                  width: 72,
                  render: (_: unknown, r: Row) => (
                    <Popconfirm
                      title="Remover esta pausa?"
                      okText="Remover"
                      cancelText="Cancelar"
                      onConfirm={async () => {
                        try {
                          await api.deleteCalendarBreak(String(r.id));
                          message.success('Pausa removida');
                          await load();
                        } catch (e) {
                          message.error(e instanceof Error ? e.message : 'Erro');
                        }
                      }}
                    >
                      <Button type="text" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  ),
                },
              ]
            : []),
        ]}
      />
    </Space>
  );
}

function ServedPublicPanel() {
  const [summary, setSummary] = useState<Row | null>(null);
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);

  const loadJson = async () => {
    try {
      const data = await api.servedPublicJson(
        range[0].format('YYYY-MM-DD'),
        range[1].format('YYYY-MM-DD'),
      );
      setSummary(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro');
    }
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Space wrap>
        <DatePicker.RangePicker value={range} onChange={(v) => v && setRange(v as [Dayjs, Dayjs])} />
        <Button onClick={() => void loadJson()}>Consultar</Button>
        <Button
          onClick={async () => {
            try {
              await api.downloadServedPublic({
                from: range[0].format('YYYY-MM-DD'),
                to: range[1].format('YYYY-MM-DD'),
                format: 'csv',
              });
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          CSV
        </Button>
        <Button
          type="primary"
          onClick={async () => {
            try {
              await api.downloadServedPublic({
                from: range[0].format('YYYY-MM-DD'),
                to: range[1].format('YYYY-MM-DD'),
                format: 'pdf',
              });
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          PDF
        </Button>
      </Space>

      {summary && (
        <>
          <Space size="large" wrap>
            <Card size="small">
              <Statistic
                title="Beneficiários únicos"
                value={Number(summary.uniqueBeneficiaries ?? 0)}
              />
            </Card>
            <Card size="small" style={{ minWidth: 220 }}>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>Faixas etárias</div>
              {Object.entries((summary.ageBuckets as Row) ?? {}).map(([k, v]) => (
                <div key={k}>
                  {k}: {String(v)}
                </div>
              ))}
            </Card>
          </Space>
          <Table
            size="middle"
            rowKey={(r) => String(r.studentId)}
            dataSource={(summary.beneficiaries as Row[]) ?? []}
            pagination={{ pageSize: 10 }}
            columns={[
              { title: 'Nome', dataIndex: 'fullName' },
              { title: 'Idade', dataIndex: 'age', width: 80 },
              { title: 'Bairro', dataIndex: 'neighborhood' },
              { title: 'Presenças', dataIndex: 'presences', width: 100 },
              {
                title: 'Turmas',
                render: (_, r) => ((r.classGroups as string[]) ?? []).join(', '),
              },
            ]}
          />
        </>
      )}
    </Space>
  );
}
