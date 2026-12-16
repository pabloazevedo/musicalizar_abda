import {
  DownloadOutlined,
  EditOutlined,
  MoreOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  SearchOutlined,
  SwapOutlined,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Dropdown,
  Form,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { ABDA } from '../theme/abdaTheme';

type Row = Record<string, unknown>;
type StatusFilter = 'ACTIVE' | 'PAUSED' | 'ENDED' | 'CURRENT' | 'ALL';
type SortMode = 'name' | 'newest' | 'status';
type Density = 'comfortable' | 'compact';
type ViewMode = 'flat' | 'grouped';

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Ativa', color: 'success' },
  PAUSED: { label: 'Pausada', color: 'warning' },
  ENDED: { label: 'Encerrada', color: 'default' },
};

const STATUS_ORDER: Record<string, number> = { ACTIVE: 0, PAUSED: 1, ENDED: 2 };

const END_REASON_OPTS = [
  { value: 'COMPLETED', label: 'Conclusão' },
  { value: 'DROPPED', label: 'Desistência / evasão' },
  { value: 'TRANSFERRED', label: 'Transferência' },
  { value: 'OTHER', label: 'Outro' },
];

function studentName(enrollment: Row): string {
  return String((enrollment.student as Row | undefined)?.fullName ?? enrollment.studentId);
}

function formatDate(v: unknown): string {
  if (!v) return '—';
  const d = dayjs(String(v));
  return d.isValid() ? d.format('DD/MM/YYYY') : String(v);
}

function downloadCsv(filename: string, rows: string[][]) {
  const body = rows
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

type Props = {
  classGroupId: string;
  className: string;
  maxStudents?: number | null;
  enrollments: Row[];
  students: Row[];
  allGroups: Row[];
  onChanged: () => Promise<void>;
};

export function EnrollmentsPanel({
  classGroupId,
  className,
  maxStudents,
  enrollments,
  students,
  allGroups,
  onChanged,
}: Props) {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('CURRENT');
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [density, setDensity] = useState<Density>('compact');
  const [viewMode, setViewMode] = useState<ViewMode>('flat');
  const [search, setSearch] = useState('');
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Row | null>(null);
  const [enrollForm] = Form.useForm<{
    studentId: string;
    enrolledAt: Dayjs;
  }>();
  const [endForm] = Form.useForm<{
    endedAt: Dayjs;
    endReason: string;
    endReasonNotes?: string;
  }>();
  const [transferForm] = Form.useForm<{
    targetClassGroupId: string;
    endedAt: Dayjs;
    enrolledAt: Dayjs;
    endReasonNotes?: string;
  }>();

  const activeCount = enrollments.filter((e) => e.status === 'ACTIVE').length;
  const pausedCount = enrollments.filter((e) => e.status === 'PAUSED').length;
  const endedCount = enrollments.filter((e) => e.status === 'ENDED').length;
  const atCapacity =
    typeof maxStudents === 'number' && maxStudents > 0 && activeCount >= maxStudents;

  const activeStudentIds = useMemo(
    () =>
      new Set(
        enrollments.filter((e) => e.status === 'ACTIVE').map((e) => String(e.studentId)),
      ),
    [enrollments],
  );

  const candidateOptions = useMemo(() => {
    return students
      .filter((s) => !activeStudentIds.has(String(s.id)))
      .map((s) => {
        const authorized = Boolean(s.studyAuthorized);
        const wasEnded = enrollments.some(
          (e) => String(e.studentId) === String(s.id) && e.status === 'ENDED',
        );
        return {
          value: String(s.id),
          authorized,
          label: `${String(s.fullName)}${!authorized ? ' · sem autorização' : ''}${
            wasEnded ? ' · rematrícula' : ''
          }`,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [students, activeStudentIds, enrollments]);

  const visibleRows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    let rows = enrollments.filter((e) => {
      const st = String(e.status);
      if (statusFilter === 'CURRENT') return st === 'ACTIVE' || st === 'PAUSED';
      if (statusFilter === 'ALL') return true;
      return st === statusFilter;
    });
    if (q) {
      rows = rows.filter((e) => studentName(e).toLocaleLowerCase('pt-BR').includes(q));
    }
    const sorted = [...rows];
    sorted.sort((a, b) => {
      if (sortMode === 'newest') {
        const da = dayjs(String(a.enrolledAt)).valueOf();
        const db = dayjs(String(b.enrolledAt)).valueOf();
        return db - da;
      }
      if (sortMode === 'status') {
        const sa = STATUS_ORDER[String(a.status)] ?? 9;
        const sb = STATUS_ORDER[String(b.status)] ?? 9;
        if (sa !== sb) return sa - sb;
      }
      return studentName(a).localeCompare(studentName(b), 'pt-BR', { sensitivity: 'base' });
    });
    return sorted;
  }, [enrollments, statusFilter, search, sortMode]);

  const showEndColumns =
    statusFilter === 'ENDED' ||
    statusFilter === 'ALL' ||
    visibleRows.some((e) => e.status === 'ENDED' || e.endedAt);

  const groupedSections = useMemo(() => {
    if (viewMode !== 'grouped') return null;
    const order = ['ACTIVE', 'PAUSED', 'ENDED'] as const;
    return order
      .map((st) => ({
        status: st,
        rows: visibleRows.filter((e) => e.status === st),
      }))
      .filter((g) => g.rows.length > 0);
  }, [viewMode, visibleRows]);

  const otherGroups = allGroups.filter((g) => String(g.id) !== classGroupId);

  const renderActions = (r: Row) => {
    if (r.status === 'ACTIVE') {
      const items = [
        {
          key: 'pause',
          icon: <PauseCircleOutlined />,
          label: 'Pausar',
          onClick: () => void pauseOrResume(r, 'PAUSED'),
        },
        {
          key: 'transfer',
          icon: <SwapOutlined />,
          label: 'Transferir',
          disabled: !otherGroups.length,
          onClick: () => openTransfer(r),
        },
        {
          key: 'ficha',
          icon: <EditOutlined />,
          label: 'Abrir ficha',
          onClick: () => navigate(`/alunos/${String(r.studentId)}/editar`),
        },
      ];
      return (
        <Space size={4} wrap>
          <Button size="small" danger ghost onClick={() => openEnd(r)}>
            Encerrar
          </Button>
          <Dropdown menu={{ items }} trigger={['click']}>
            <Button size="small" icon={<MoreOutlined />} />
          </Dropdown>
        </Space>
      );
    }
    if (r.status === 'PAUSED') {
      return (
        <Space size={4} wrap>
          <Button
            size="small"
            type="primary"
            icon={<PlayCircleOutlined />}
            onClick={() => void pauseOrResume(r, 'ACTIVE')}
          >
            Retomar
          </Button>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'end',
                  label: 'Encerrar',
                  danger: true,
                  onClick: () => openEnd(r),
                },
                {
                  key: 'ficha',
                  icon: <EditOutlined />,
                  label: 'Abrir ficha',
                  onClick: () => navigate(`/alunos/${String(r.studentId)}/editar`),
                },
              ],
            }}
            trigger={['click']}
          >
            <Button size="small" icon={<MoreOutlined />} />
          </Dropdown>
        </Space>
      );
    }
    return (
      <Space size={4} wrap>
        <Button size="small" type="link" onClick={() => openEnroll(String(r.studentId))}>
          Rematricular
        </Button>
        <Button
          size="small"
          type="link"
          icon={<EditOutlined />}
          onClick={() => navigate(`/alunos/${String(r.studentId)}/editar`)}
        />
      </Space>
    );
  };

  const tableColumns: ColumnsType<Row> = [
    {
      title: 'Aluno',
      ellipsis: true,
      render: (_, r) => (
        <button
          type="button"
          className="abda-enrollments__name-link"
          onClick={() => navigate(`/alunos/${String(r.studentId)}/editar`)}
        >
          {studentName(r)}
        </button>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      width: density === 'compact' ? 96 : 120,
      render: (s: string) => {
        const meta = STATUS_LABEL[s] ?? { label: s, color: 'default' };
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Início',
      dataIndex: 'enrolledAt',
      width: 100,
      render: (v: string) => formatDate(v),
    },
    ...(showEndColumns
      ? ([
          {
            title: 'Fim',
            dataIndex: 'endedAt',
            width: 100,
            render: (v: string | null) => formatDate(v),
          },
          {
            title: 'Saída',
            dataIndex: 'endReason',
            ellipsis: true,
            width: density === 'compact' ? 140 : 200,
            render: (v: string | null, r: Row) => {
              if (!v) return <Typography.Text type="secondary">—</Typography.Text>;
              const label = END_REASON_OPTS.find((o) => o.value === v)?.label ?? v;
              const notes = r.endReasonNotes ? String(r.endReasonNotes) : '';
              return (
                <span title={notes ? `${label} · ${notes}` : label}>
                  {label}
                  {notes ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                      {notes}
                    </Typography.Text>
                  ) : null}
                </span>
              );
            },
          },
        ] as ColumnsType<Row>)
      : []),
    {
      title: '',
      key: 'actions',
      width: density === 'compact' ? 130 : 160,
      align: 'right',
      render: (_, r) => renderActions(r),
    },
  ];

  const renderTable = (rows: Row[], opts?: { hideStatus?: boolean }) => (
    <Table
      size={density === 'compact' ? 'small' : 'middle'}
      rowKey={(r) => String(r.id)}
      dataSource={rows}
      pagination={rows.length > 20 ? { pageSize: 20, size: 'small', showTotal: (t) => `${t}` } : false}
      locale={{ emptyText: 'Nenhuma matrícula neste filtro.' }}
      className={density === 'compact' ? 'abda-enrollments__table--compact' : undefined}
      rowClassName={(r) =>
        r.status === 'ENDED'
          ? 'abda-enrollments__row--ended'
          : r.status === 'PAUSED'
            ? 'abda-enrollments__row--paused'
            : ''
      }
      columns={
        opts?.hideStatus
          ? tableColumns.filter((c) => !('dataIndex' in c && c.dataIndex === 'status'))
          : tableColumns
      }
    />
  );

  const openEnroll = (prefillStudentId?: string) => {
    enrollForm.setFieldsValue({
      studentId: prefillStudentId,
      enrolledAt: dayjs(),
    });
    setEnrollOpen(true);
  };

  const submitEnroll = async () => {
    const values = await enrollForm.validateFields();
    const student = students.find((s) => String(s.id) === values.studentId);
    if (student && !student.studyAuthorized) {
      message.warning(
        'Este aluno ainda não tem autorização de estudo/LGPD completa. Atualize a ficha antes de matricular.',
      );
      return;
    }
    if (atCapacity) {
      const ok = await new Promise<boolean>((resolve) => {
        Modal.confirm({
          title: 'Turma no limite de vagas',
          content: `Há ${activeCount} matrícula(s) ativa(s) e o limite é ${maxStudents}. Deseja matricular mesmo assim?`,
          okText: 'Matricular mesmo assim',
          cancelText: 'Cancelar',
          onOk: () => resolve(true),
          onCancel: () => resolve(false),
        });
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await api.enroll(classGroupId, values.studentId, values.enrolledAt.format('YYYY-MM-DD'));
      message.success('Matrícula registrada');
      setEnrollOpen(false);
      enrollForm.resetFields();
      await onChanged();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao matricular');
    } finally {
      setBusy(false);
    }
  };

  const openEnd = (row: Row) => {
    setSelected(row);
    endForm.setFieldsValue({
      endedAt: dayjs(),
      endReason: 'DROPPED',
      endReasonNotes: undefined,
    });
    setEndOpen(true);
  };

  const submitEnd = async () => {
    if (!selected) return;
    const values = await endForm.validateFields();
    setBusy(true);
    try {
      await api.updateEnrollment(String(selected.id), {
        status: 'ENDED',
        endedAt: values.endedAt.format('YYYY-MM-DD'),
        endReason: values.endReason,
        endReasonNotes: values.endReasonNotes?.trim() || null,
      });
      message.success('Matrícula encerrada');
      setEndOpen(false);
      setSelected(null);
      await onChanged();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro');
    } finally {
      setBusy(false);
    }
  };

  const pauseOrResume = async (row: Row, next: 'PAUSED' | 'ACTIVE') => {
    setBusy(true);
    try {
      await api.updateEnrollment(String(row.id), {
        status: next,
        endedAt: null,
        endReason: null,
        endReasonNotes: null,
      });
      message.success(next === 'PAUSED' ? 'Matrícula pausada' : 'Matrícula reativada');
      await onChanged();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro');
    } finally {
      setBusy(false);
    }
  };

  const openTransfer = (row: Row) => {
    setSelected(row);
    transferForm.setFieldsValue({
      targetClassGroupId: undefined,
      endedAt: dayjs(),
      enrolledAt: dayjs(),
      endReasonNotes: undefined,
    });
    setTransferOpen(true);
  };

  const submitTransfer = async () => {
    if (!selected) return;
    const values = await transferForm.validateFields();
    setBusy(true);
    try {
      await api.updateEnrollment(String(selected.id), {
        status: 'ENDED',
        endedAt: values.endedAt.format('YYYY-MM-DD'),
        endReason: 'TRANSFERRED',
        endReasonNotes: values.endReasonNotes?.trim() || 'Transferência entre turmas',
      });
      await api.enroll(
        values.targetClassGroupId,
        String(selected.studentId),
        values.enrolledAt.format('YYYY-MM-DD'),
      );
      message.success('Aluno transferido');
      setTransferOpen(false);
      setSelected(null);
      await onChanged();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro na transferência');
    } finally {
      setBusy(false);
    }
  };

  const exportMonth = () => {
    const monthStart = dayjs().startOf('month');
    const monthEnd = dayjs().endOf('month');
    const covered = enrollments.filter((e) => {
      const start = dayjs(String(e.enrolledAt));
      const end = e.endedAt ? dayjs(String(e.endedAt)) : null;
      if (!start.isValid()) return false;
      if (start.isAfter(monthEnd, 'day')) return false;
      if (end && end.isBefore(monthStart, 'day')) return false;
      return true;
    });
    downloadCsv(`matriculados-${className.replace(/\s+/g, '-')}-${dayjs().format('YYYY-MM')}.csv`, [
      ['Turma', 'Aluno', 'Status', 'Início', 'Fim', 'Motivo saída', 'Observação'],
      ...covered.map((e) => [
        className,
        studentName(e),
        STATUS_LABEL[String(e.status)]?.label ?? String(e.status),
        formatDate(e.enrolledAt),
        formatDate(e.endedAt),
        END_REASON_OPTS.find((o) => o.value === e.endReason)?.label ?? String(e.endReason ?? ''),
        String(e.endReasonNotes ?? ''),
      ]),
    ]);
    message.success(`Exportadas ${covered.length} matrícula(s) do mês`);
  };

  if (!enrollments.length && !students.length) {
    return (
      <EmptyState
        title="Sem alunos cadastrados"
        description="Cadastre alunos antes de matricular nesta turma."
        actionLabel="Ir para Alunos"
        onAction={() => navigate('/alunos')}
      />
    );
  }

  return (
    <div className="abda-enrollments">
      <div className="abda-enrollments__head">
        <div>
          <Typography.Text strong style={{ color: ABDA.primary, fontSize: 15 }}>
            Matrículas — {className}
          </Typography.Text>
          <div style={{ marginTop: 8 }}>
            <Space wrap size={[4, 4]}>
              <Tag icon={<TeamOutlined />} color="success">
                {activeCount} ativa{activeCount === 1 ? '' : 's'}
              </Tag>
              {pausedCount > 0 ? <Tag color="warning">{pausedCount} pausada(s)</Tag> : null}
              <Tag>{endedCount} encerrada(s)</Tag>
              {typeof maxStudents === 'number' && maxStudents > 0 ? (
                <Tag color={atCapacity ? 'error' : 'processing'}>
                  Vagas: {activeCount}/{maxStudents}
                  {atCapacity ? ' · lotada' : ''}
                </Tag>
              ) : (
                <Tag>Sem limite de vagas definido</Tag>
              )}
            </Space>
          </div>
        </div>
        <Space wrap>
          <Button icon={<DownloadOutlined />} onClick={exportMonth}>
            Exportar mês
          </Button>
          <Button type="primary" icon={<UserAddOutlined />} onClick={() => openEnroll()}>
            Nova matrícula
          </Button>
        </Space>
      </div>

      <div className="abda-enrollments__toolbar">
        <Segmented
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as StatusFilter)}
          options={[
            { label: `Em curso (${activeCount + pausedCount})`, value: 'CURRENT' },
            { label: `Ativas (${activeCount})`, value: 'ACTIVE' },
            { label: `Pausadas (${pausedCount})`, value: 'PAUSED' },
            { label: `Encerradas (${endedCount})`, value: 'ENDED' },
            { label: `Todas (${enrollments.length})`, value: 'ALL' },
          ]}
        />
        <div className="abda-enrollments__toolbar-row">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Buscar aluno"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 240 }}
          />
          <Segmented
            size="small"
            value={viewMode}
            onChange={(v) => setViewMode(v as ViewMode)}
            options={[
              { label: 'Lista', value: 'flat' },
              { label: 'Por status', value: 'grouped' },
            ]}
          />
          <Segmented
            size="small"
            value={density}
            onChange={(v) => setDensity(v as Density)}
            options={[
              { label: 'Compacta', value: 'compact' },
              { label: 'Confortável', value: 'comfortable' },
            ]}
          />
          <Select
            size="small"
            value={sortMode}
            onChange={(v) => setSortMode(v)}
            style={{ width: 150 }}
            options={[
              { value: 'name', label: 'Ordenar: nome' },
              { value: 'newest', label: 'Ordenar: recente' },
              { value: 'status', label: 'Ordenar: status' },
            ]}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {visibleRows.length} na vista
          </Typography.Text>
        </div>
      </div>

      {atCapacity ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Turma no limite de vagas"
          description="Novas matrículas pedem confirmação extra. Ajuste o limite na criação da turma ou encerre vagas."
        />
      ) : null}

      {viewMode === 'grouped' && groupedSections ? (
        <div className="abda-enrollments__groups">
          {groupedSections.length === 0 ? (
            <Typography.Text type="secondary">Nenhuma matrícula neste filtro.</Typography.Text>
          ) : (
            groupedSections.map((g) => {
              const meta = STATUS_LABEL[g.status];
              return (
                <section key={g.status} className="abda-enrollments__group">
                  <div className="abda-enrollments__group-head">
                    <Tag color={meta.color}>{meta.label}</Tag>
                    <Typography.Text type="secondary">{g.rows.length}</Typography.Text>
                  </div>
                  {renderTable(g.rows, { hideStatus: true })}
                </section>
              );
            })
          )}
        </div>
      ) : (
        renderTable(visibleRows)
      )}

      <Modal
        title="Nova matrícula"
        open={enrollOpen}
        onCancel={() => setEnrollOpen(false)}
        destroyOnClose
        confirmLoading={busy}
        onOk={() => void submitEnroll()}
        okText="Confirmar matrícula"
      >
        <Form form={enrollForm} layout="vertical" requiredMark={false}>
          <Form.Item
            name="studentId"
            label="Aluno"
            rules={[{ required: true, message: 'Escolha o aluno' }]}
            extra="Alunos sem autorização de estudo precisam completar a ficha antes."
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Buscar por nome"
              options={candidateOptions.map((o) => ({
                value: o.value,
                label: o.label,
                disabled: !o.authorized,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="enrolledAt"
            label="Data de início"
            rules={[{ required: true, message: 'Informe a data' }]}
          >
            <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={selected ? `Encerrar matrícula — ${studentName(selected)}` : 'Encerrar matrícula'}
        open={endOpen}
        onCancel={() => {
          setEndOpen(false);
          setSelected(null);
        }}
        destroyOnClose
        confirmLoading={busy}
        onOk={() => void submitEnd()}
        okText="Encerrar"
        okButtonProps={{ danger: true }}
      >
        <Form form={endForm} layout="vertical" requiredMark={false}>
          <Form.Item
            name="endedAt"
            label="Data de fim"
            rules={[{ required: true, message: 'Informe a data' }]}
          >
            <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
          </Form.Item>
          <Form.Item
            name="endReason"
            label="Motivo"
            rules={[{ required: true, message: 'Informe o motivo' }]}
          >
            <Select options={END_REASON_OPTS} />
          </Form.Item>
          <Form.Item name="endReasonNotes" label="Observação">
            <Input.TextArea rows={2} placeholder="Opcional" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={selected ? `Transferir — ${studentName(selected)}` : 'Transferir'}
        open={transferOpen}
        onCancel={() => {
          setTransferOpen(false);
          setSelected(null);
        }}
        destroyOnClose
        confirmLoading={busy}
        onOk={() => void submitTransfer()}
        okText="Confirmar transferência"
      >
        <Typography.Paragraph type="secondary">
          Encerra a matrícula nesta turma (motivo transferência) e cria matrícula ativa no destino.
        </Typography.Paragraph>
        <Form form={transferForm} layout="vertical" requiredMark={false}>
          <Form.Item
            name="targetClassGroupId"
            label="Turma de destino"
            rules={[{ required: true, message: 'Escolha a turma' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Selecione"
              options={otherGroups.map((g) => ({
                value: String(g.id),
                label: `${String(g.name)}${
                  g.instrumentOrSubject ? ` · ${String(g.instrumentOrSubject)}` : ''
                }`,
              }))}
            />
          </Form.Item>
          <Form.Item name="endedAt" label="Fim na turma atual" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
          </Form.Item>
          <Form.Item name="enrolledAt" label="Início na turma destino" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
          </Form.Item>
          <Form.Item name="endReasonNotes" label="Observação">
            <Input.TextArea rows={2} placeholder="Opcional" />
          </Form.Item>
        </Form>
      </Modal>

      {!candidateOptions.length && enrollments.length > 0 ? (
        <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12 }}>
          Todos os alunos autorizados já estão com matrícula ativa nesta turma.{' '}
          <Link to="/alunos/novo">Cadastrar novo aluno</Link>
        </Typography.Text>
      ) : null}
    </div>
  );
}
