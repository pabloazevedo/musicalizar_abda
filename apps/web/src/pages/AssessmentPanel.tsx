import {
  DownloadOutlined,
  EditOutlined,
  FormOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { ABDA } from '../theme/abdaTheme';

type Row = Record<string, unknown>;

const RUBRIC_OPTS = [
  { value: 'Ritmo', label: 'Ritmo' },
  { value: 'Postura', label: 'Postura' },
  { value: 'Leitura', label: 'Leitura' },
  { value: 'Participação', label: 'Participação' },
  { value: 'Técnica', label: 'Técnica' },
  { value: 'Expressão', label: 'Expressão' },
  { value: 'Afinação', label: 'Afinação' },
  { value: 'Outra', label: 'Outra…' },
];

function enrolledOnDate(enrollment: Row, isoDate: string): boolean {
  const enrolledAt = String(enrollment.enrolledAt ?? '');
  const endedAt = enrollment.endedAt ? String(enrollment.endedAt) : null;
  if (!enrolledAt || enrolledAt > isoDate) return false;
  if (endedAt && endedAt < isoDate) return false;
  return true;
}

function studentName(enrollment: Row): string {
  return String((enrollment.student as Row | undefined)?.fullName ?? enrollment.studentId);
}

function formatDate(v: unknown): string {
  if (!v) return '—';
  const d = dayjs(String(v));
  return d.isValid() ? d.format('DD/MM/YYYY') : String(v);
}

function formatScore(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : String(v);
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

function resolveRubric(label: string | undefined, custom: string | undefined): string | null {
  if (!label) return null;
  if (label === 'Outra') {
    const t = (custom ?? '').trim();
    return t || null;
  }
  return label;
}

type Props = {
  classGroupId: string;
  className: string;
  enrollments: Row[];
};

export function AssessmentPanel({ classGroupId, className, enrollments }: Props) {
  const [assessments, setAssessments] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filterStudentId, setFilterStudentId] = useState<string | undefined>();
  const [editRow, setEditRow] = useState<Row | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [lastStudentId, setLastStudentId] = useState<string | undefined>();

  const [form] = Form.useForm<{
    studentId: string;
    assessedAt: Dayjs;
    score?: number | null;
    rubricLabel?: string;
    rubricCustom?: string;
    comment: string;
  }>();
  const [editForm] = Form.useForm<{
    assessedAt: Dayjs;
    score?: number | null;
    rubricLabel?: string;
    rubricCustom?: string;
    comment: string;
  }>();
  const [batchForm] = Form.useForm<{
    assessedAt: Dayjs;
    rubricLabel?: string;
    rubricCustom?: string;
  }>();
  const [batchScores, setBatchScores] = useState<Record<string, number | null | undefined>>({});
  const [batchComments, setBatchComments] = useState<Record<string, string>>({});
  const [batchBusy, setBatchBusy] = useState(false);

  const assessedAtWatch = Form.useWatch('assessedAt', form) as Dayjs | undefined;
  const rubricWatch = Form.useWatch('rubricLabel', form) as string | undefined;
  const batchDateWatch = Form.useWatch('assessedAt', batchForm) as Dayjs | undefined;
  const batchRubricWatch = Form.useWatch('rubricLabel', batchForm) as string | undefined;
  const editRubricWatch = Form.useWatch('rubricLabel', editForm) as string | undefined;

  const isoDate = (assessedAtWatch ?? dayjs()).format('YYYY-MM-DD');
  const batchIso = (batchDateWatch ?? dayjs()).format('YYYY-MM-DD');

  const eligible = useMemo(
    () => enrollments.filter((e) => enrolledOnDate(e, isoDate)),
    [enrollments, isoDate],
  );

  const batchEligible = useMemo(
    () => enrollments.filter((e) => enrolledOnDate(e, batchIso)),
    [enrollments, batchIso],
  );

  const studentOptions = useMemo(
    () =>
      eligible.map((e) => ({
        value: String(e.studentId),
        label: studentName(e),
      })),
    [eligible],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listAssessments({ classGroupId });
      setAssessments(data);
    } finally {
      setLoading(false);
    }
  }, [classGroupId]);

  useEffect(() => {
    void load().catch((e: Error) => message.error(e.message));
  }, [load]);

  useEffect(() => {
    setLastStudentId(undefined);
    setFilterStudentId(undefined);
    form.resetFields();
    form.setFieldsValue({ assessedAt: dayjs() });
    batchForm.resetFields();
    batchForm.setFieldsValue({ assessedAt: dayjs() });
    setBatchScores({});
    setBatchComments({});
  }, [classGroupId, form, batchForm]);

  const filteredHistory = useMemo(() => {
    if (!filterStudentId) return assessments;
    return assessments.filter((a) => String(a.studentId) === filterStudentId);
  }, [assessments, filterStudentId]);

  const nameByStudent = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of enrollments) {
      m.set(String(e.studentId), studentName(e));
    }
    for (const a of assessments) {
      const id = String(a.studentId);
      if (!m.has(id) && a.studentName) m.set(id, String(a.studentName));
    }
    return m;
  }, [enrollments, assessments]);

  const onCreate = async (v: {
    studentId: string;
    assessedAt: Dayjs;
    score?: number | null;
    rubricLabel?: string;
    rubricCustom?: string;
    comment: string;
  }) => {
    setSaving(true);
    try {
      const rubric = resolveRubric(v.rubricLabel, v.rubricCustom);
      await api.createAssessment({
        studentId: v.studentId,
        classGroupId,
        assessedAt: v.assessedAt.format('YYYY-MM-DD'),
        score: v.score ?? null,
        rubricLabel: rubric,
        comment: v.comment.trim(),
      });
      const name = nameByStudent.get(v.studentId) ?? 'Aluno';
      const scoreLabel = v.score != null ? ` · nota ${v.score}` : '';
      message.success(`Avaliação de ${name} salva${scoreLabel}`);
      setLastStudentId(v.studentId);
      form.setFieldsValue({
        studentId: v.studentId,
        assessedAt: v.assessedAt,
        score: undefined,
        comment: undefined,
        rubricLabel: v.rubricLabel,
        rubricCustom: v.rubricCustom,
      });
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (row: Row) => {
    setEditRow(row);
    const rubric = row.rubricLabel ? String(row.rubricLabel) : undefined;
    const known = RUBRIC_OPTS.some((o) => o.value === rubric && o.value !== 'Outra');
    editForm.setFieldsValue({
      assessedAt: dayjs(String(row.assessedAt)),
      score: row.score != null ? Number(row.score) : undefined,
      rubricLabel: known ? rubric : rubric ? 'Outra' : undefined,
      rubricCustom: known ? undefined : rubric,
      comment: String(row.comment ?? ''),
    });
  };

  const onEdit = async () => {
    if (!editRow) return;
    try {
      const v = await editForm.validateFields();
      setEditBusy(true);
      const rubric = resolveRubric(v.rubricLabel, v.rubricCustom);
      const payload: Record<string, unknown> = {
        assessedAt: v.assessedAt.format('YYYY-MM-DD'),
        rubricLabel: rubric ?? '',
        comment: v.comment.trim(),
      };
      if (v.score == null || v.score === undefined) {
        payload.clearScore = true;
      } else {
        payload.score = v.score;
      }
      await api.updateAssessment(String(editRow.id), payload);
      message.success('Avaliação atualizada');
      setEditRow(null);
      await load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in e) return;
      message.error(e instanceof Error ? e.message : 'Erro ao atualizar');
    } finally {
      setEditBusy(false);
    }
  };

  const onBatchSave = async () => {
    try {
      const meta = await batchForm.validateFields();
      const items = batchEligible
        .map((e) => {
          const id = String(e.studentId);
          const comment = (batchComments[id] ?? '').trim();
          if (!comment) return null;
          return {
            studentId: id,
            score: batchScores[id] ?? null,
            comment,
          };
        })
        .filter((x): x is { studentId: string; score: number | null; comment: string } => !!x);

      if (!items.length) {
        message.warning('Preencha o comentário de pelo menos um aluno para salvar o lote.');
        return;
      }

      setBatchBusy(true);
      const rubric = resolveRubric(meta.rubricLabel, meta.rubricCustom);
      await api.createAssessmentsBatch({
        classGroupId,
        assessedAt: meta.assessedAt.format('YYYY-MM-DD'),
        rubricLabel: rubric,
        items,
      });
      message.success(`${items.length} avaliação(ões) registradas`);
      setBatchScores({});
      setBatchComments({});
      await load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in e) return;
      message.error(e instanceof Error ? e.message : 'Erro no lote');
    } finally {
      setBatchBusy(false);
    }
  };

  const exportCsv = () => {
    const rows = filteredHistory;
    downloadCsv(`avaliacoes-${className.replace(/\s+/g, '-')}-${dayjs().format('YYYY-MM-DD')}.csv`, [
      ['Turma', 'Data', 'Aluno', 'Nota', 'Rubrica', 'Comentário', 'Atualizado em'],
      ...rows.map((a) => [
        className,
        formatDate(a.assessedAt),
        String(a.studentName ?? nameByStudent.get(String(a.studentId)) ?? a.studentId),
        formatScore(a.score),
        String(a.rubricLabel ?? ''),
        String(a.comment ?? ''),
        formatDate(a.updatedAt ?? a.createdAt),
      ]),
    ]);
    message.success(`Exportadas ${rows.length} avaliação(ões)`);
  };

  const historyStudentOpts = useMemo(() => {
    const ids = new Set(assessments.map((a) => String(a.studentId)));
    return [...ids].map((id) => ({
      value: id,
      label: nameByStudent.get(id) ?? id,
    }));
  }, [assessments, nameByStudent]);

  if (!enrollments.length) {
    return (
      <EmptyState
        title="Sem matrículas nesta turma"
        description="É preciso matricular alunos antes de registrar avaliações."
      />
    );
  }

  return (
    <div className="abda-assessments">
      <div style={{ marginBottom: 16 }}>
        <Typography.Text strong style={{ color: ABDA.primary, fontSize: 15 }}>
          Avaliações — {className}
        </Typography.Text>
        <Typography.Paragraph type="secondary" style={{ margin: '6px 0 0', maxWidth: 640 }}>
          Nota de 0 a 10 (opcional). Rubrica = aspecto observado (ritmo, postura…). Alunos com
          matrícula vigente na data entram na lista — inclusive pausados/encerrados no período.
        </Typography.Paragraph>
      </div>

      <Tabs
        items={[
          {
            key: 'single',
            label: (
              <span>
                <UserOutlined /> Individual
              </span>
            ),
            children: (
              <Form
                form={form}
                layout="vertical"
                requiredMark={false}
                style={{ maxWidth: 520 }}
                initialValues={{ assessedAt: dayjs() }}
                onFinish={(v) => void onCreate(v)}
              >
                {!eligible.length ? (
                  <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Nenhum aluno com matrícula vigente nesta data."
                    description="Ajuste a data ou confira as matrículas da turma."
                  />
                ) : null}
                <Form.Item name="studentId" label="Aluno" rules={[{ required: true, message: 'Selecione o aluno' }]}>
                  <Select
                    showSearch
                    optionFilterProp="label"
                    placeholder="Buscar aluno"
                    options={studentOptions}
                    disabled={!eligible.length}
                  />
                </Form.Item>
                <Form.Item name="assessedAt" label="Data" rules={[{ required: true }]}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item
                  name="score"
                  label="Nota (0–10)"
                  extra="Deixe em branco se preferir só o comentário descritivo."
                >
                  <InputNumber min={0} max={10} step={0.5} style={{ width: '100%' }} placeholder="Sem nota" />
                </Form.Item>
                <Form.Item name="rubricLabel" label="Rubrica">
                  <Select allowClear placeholder="Aspecto observado" options={RUBRIC_OPTS} />
                </Form.Item>
                {rubricWatch === 'Outra' ? (
                  <Form.Item
                    name="rubricCustom"
                    label="Rubrica personalizada"
                    rules={[{ required: true, message: 'Informe a rubrica' }]}
                  >
                    <Input placeholder="Ex.: Coordenação motora" />
                  </Form.Item>
                ) : null}
                <Form.Item
                  name="comment"
                  label="Comentário"
                  rules={[{ required: true, message: 'Descreva o progresso' }]}
                >
                  <Input.TextArea rows={3} placeholder="Como foi o progresso?" />
                </Form.Item>
                <Space wrap>
                  <Button type="primary" htmlType="submit" loading={saving} icon={<FormOutlined />}>
                    Salvar avaliação
                  </Button>
                  {lastStudentId ? (
                    <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                      Aluno mantido para a próxima — só nota e comentário foram limpos.
                    </Typography.Text>
                  ) : null}
                </Space>
              </Form>
            ),
          },
          {
            key: 'batch',
            label: (
              <span>
                <TeamOutlined /> Lote
              </span>
            ),
            children: (
              <div>
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16, maxWidth: 720 }}
                  message="Mesma data e rubrica para todos. Só entram alunos com comentário preenchido."
                />
                <Form form={batchForm} layout="vertical" initialValues={{ assessedAt: dayjs() }} style={{ maxWidth: 480 }}>
                  <Form.Item name="assessedAt" label="Data" rules={[{ required: true }]}>
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item name="rubricLabel" label="Rubrica">
                    <Select allowClear placeholder="Aspecto observado" options={RUBRIC_OPTS} />
                  </Form.Item>
                  {batchRubricWatch === 'Outra' ? (
                    <Form.Item
                      name="rubricCustom"
                      label="Rubrica personalizada"
                      rules={[{ required: true, message: 'Informe a rubrica' }]}
                    >
                      <Input placeholder="Ex.: Coordenação motora" />
                    </Form.Item>
                  ) : null}
                </Form>

                {!batchEligible.length ? (
                  <EmptyState
                    title="Sem alunos vigentes nesta data"
                    description="Escolha outra data ou revise as matrículas."
                  />
                ) : (
                  <Table
                    size="small"
                    rowKey={(r) => String(r.studentId)}
                    pagination={false}
                    dataSource={batchEligible}
                    scroll={{ x: true }}
                    columns={[
                      {
                        title: 'Aluno',
                        render: (_, r) => (
                          <Link to={`/alunos/${String(r.studentId)}/editar`}>{studentName(r)}</Link>
                        ),
                      },
                      {
                        title: 'Nota',
                        width: 110,
                        render: (_, r) => {
                          const id = String(r.studentId);
                          return (
                            <InputNumber
                              min={0}
                              max={10}
                              step={0.5}
                              style={{ width: '100%' }}
                              placeholder="—"
                              value={batchScores[id] ?? undefined}
                              onChange={(n) =>
                                setBatchScores((prev) => ({ ...prev, [id]: n ?? null }))
                              }
                            />
                          );
                        },
                      },
                      {
                        title: 'Comentário',
                        render: (_, r) => {
                          const id = String(r.studentId);
                          return (
                            <Input.TextArea
                              rows={1}
                              placeholder="Obrigatório para incluir no lote"
                              value={batchComments[id] ?? ''}
                              onChange={(ev) =>
                                setBatchComments((prev) => ({ ...prev, [id]: ev.target.value }))
                              }
                            />
                          );
                        },
                      },
                    ]}
                  />
                )}

                <Button
                  type="primary"
                  style={{ marginTop: 16 }}
                  loading={batchBusy}
                  disabled={!batchEligible.length}
                  onClick={() => void onBatchSave()}
                >
                  Salvar lote
                </Button>
              </div>
            ),
          },
          {
            key: 'history',
            label: `Histórico (${assessments.length})`,
            children: (
              <div>
                <Space wrap style={{ marginBottom: 12 }}>
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    placeholder="Filtrar por aluno"
                    style={{ minWidth: 220 }}
                    value={filterStudentId}
                    onChange={(v) => setFilterStudentId(v)}
                    options={historyStudentOpts}
                  />
                  <Button icon={<DownloadOutlined />} onClick={exportCsv} disabled={!filteredHistory.length}>
                    Exportar CSV
                  </Button>
                </Space>
                <Table
                  size="middle"
                  loading={loading}
                  rowKey={(r) => String(r.id)}
                  dataSource={filteredHistory}
                  locale={{ emptyText: 'Nenhuma avaliação nesta turma ainda.' }}
                  pagination={{ pageSize: 10, hideOnSinglePage: true }}
                  scroll={{ x: true }}
                  columns={[
                    {
                      title: 'Data',
                      dataIndex: 'assessedAt',
                      width: 110,
                      render: (v) => formatDate(v),
                    },
                    {
                      title: 'Aluno',
                      render: (_, r) => {
                        const id = String(r.studentId);
                        const name = String(r.studentName ?? nameByStudent.get(id) ?? id);
                        return <Link to={`/alunos/${id}/editar`}>{name}</Link>;
                      },
                    },
                    {
                      title: 'Nota',
                      dataIndex: 'score',
                      width: 72,
                      render: (v) =>
                        v == null ? (
                          <Typography.Text type="secondary">—</Typography.Text>
                        ) : (
                          <Tag color="processing">{formatScore(v)}</Tag>
                        ),
                    },
                    {
                      title: 'Rubrica',
                      dataIndex: 'rubricLabel',
                      render: (v) => (v ? <Tag>{String(v)}</Tag> : '—'),
                    },
                    {
                      title: 'Comentário',
                      dataIndex: 'comment',
                      ellipsis: true,
                    },
                    {
                      title: '',
                      width: 72,
                      render: (_, r) => (
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => openEdit(r)}
                        >
                          Editar
                        </Button>
                      ),
                    },
                  ]}
                />
              </div>
            ),
          },
        ]}
      />

      <Modal
        title="Corrigir avaliação"
        open={!!editRow}
        onCancel={() => setEditRow(null)}
        onOk={() => void onEdit()}
        confirmLoading={editBusy}
        okText="Salvar correção"
        destroyOnClose
      >
        {editRow ? (
          <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
            {String(editRow.studentName ?? nameByStudent.get(String(editRow.studentId)) ?? 'Aluno')}
          </Typography.Paragraph>
        ) : null}
        <Form form={editForm} layout="vertical" requiredMark={false}>
          <Form.Item name="assessedAt" label="Data" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="score" label="Nota (0–10)">
            <InputNumber min={0} max={10} step={0.5} style={{ width: '100%' }} placeholder="Sem nota" />
          </Form.Item>
          <Form.Item name="rubricLabel" label="Rubrica">
            <Select allowClear placeholder="Aspecto observado" options={RUBRIC_OPTS} />
          </Form.Item>
          {editRubricWatch === 'Outra' ? (
            <Form.Item
              name="rubricCustom"
              label="Rubrica personalizada"
              rules={[{ required: true, message: 'Informe a rubrica' }]}
            >
              <Input />
            </Form.Item>
          ) : null}
          <Form.Item name="comment" label="Comentário" rules={[{ required: true }]}>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
