import { ReadOutlined } from '@ant-design/icons';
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
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

type Row = Record<string, unknown>;

const ATT_OPTS = [
  { value: 'PRESENT', label: 'Presente' },
  { value: 'ABSENT', label: 'Falta' },
  { value: 'LATE', label: 'Atraso' },
  { value: 'EXCUSED', label: 'Justificada' },
];

const SESSION_OPTS = [
  { value: 'HELD', label: 'Realizada' },
  { value: 'CANCELLED', label: 'Cancelada' },
  { value: 'HOLIDAY', label: 'Feriado / pausa' },
  { value: 'MAKEUP', label: 'Reposição' },
];

const END_REASON_OPTS = [
  { value: 'COMPLETED', label: 'Conclusão' },
  { value: 'DROPPED', label: 'Desistência / evasão' },
  { value: 'TRANSFERRED', label: 'Transferência' },
  { value: 'OTHER', label: 'Outro' },
];

export function ClassesPage() {
  const [groups, setGroups] = useState<Row[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [enrollments, setEnrollments] = useState<Row[]>([]);
  const [students, setStudents] = useState<Row[]>([]);
  const [teachers, setTeachers] = useState<Row[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [loadingGroups, setLoadingGroups] = useState(true);

  const loadGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      const data = await api.listClassGroups();
      setGroups(data);
      setSelectedId((prev) => prev ?? (data[0] ? String(data[0].id) : null));
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const [ens, sts] = await Promise.all([api.listEnrollments(id), api.listStudents()]);
    setEnrollments(ens);
    setStudents(sts);
  }, []);

  useEffect(() => {
    void loadGroups().catch((e: Error) => message.error(e.message));
    if (api.isStaff) {
      void api.listTeachers().then(setTeachers).catch(() => undefined);
    }
  }, [loadGroups]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId).catch((e: Error) => message.error(e.message));
  }, [selectedId, loadDetail]);

  const selected = groups.find((g) => String(g.id) === selectedId);
  const activeEns = enrollments.filter((e) => e.status === 'ACTIVE');
  const enrolledIds = new Set(activeEns.map((e) => String(e.studentId)));
  const candidates = students.filter((s) => !enrolledIds.has(String(s.id)));

  return (
    <div>
      <PageHeader
        title="Turmas"
        subtitle="Escolha a turma e cuide de matrícula, chamada e avaliação."
        extra={
          <Button type="primary" onClick={() => setCreateOpen(true)}>
            Nova turma
          </Button>
        }
      />

      {!loadingGroups && groups.length === 0 ? (
        <EmptyState
          icon={<ReadOutlined />}
          title="Nenhuma turma ainda"
          description="Crie a primeira turma para começar matrículas e chamadas."
          actionLabel="Nova turma"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <>
          <div className="abda-surface-panel" style={{ marginBottom: 16 }}>
            <Select
              size="large"
              style={{ minWidth: 280, width: '100%', maxWidth: 420 }}
              placeholder="Selecionar turma"
              loading={loadingGroups}
              value={selectedId ?? undefined}
              onChange={setSelectedId}
              options={groups.map((g) => ({
                value: String(g.id),
                label: `${g.name}${g.instrumentOrSubject ? ` · ${g.instrumentOrSubject}` : ''}`,
              }))}
            />
          </div>

          {selected && (
            <div className="abda-surface-panel">
              <div style={{ marginBottom: 12 }}>
                <span className="abda-display" style={{ fontSize: 20, fontWeight: 700 }}>
                  {String(selected.name)}
                </span>
                {selected.instrumentOrSubject && (
                  <Tag style={{ marginLeft: 10 }}>{String(selected.instrumentOrSubject)}</Tag>
                )}
              </div>
              <Tabs
                items={[
                  {
                    key: 'enroll',
                    label: `Matrículas (${enrollments.length})`,
                    children: (
                      <Space direction="vertical" style={{ width: '100%' }} size="middle">
                        <Table
                          size="middle"
                          rowKey={(r) => String(r.id)}
                          dataSource={enrollments}
                          pagination={false}
                          locale={{ emptyText: 'Nenhum aluno matriculado nesta turma.' }}
                          columns={[
                            {
                              title: 'Aluno',
                              render: (_, r) =>
                                String((r.student as Row | undefined)?.fullName ?? r.studentId),
                            },
                            {
                              title: 'Status',
                              dataIndex: 'status',
                              render: (s: string) => (
                                <Tag color={s === 'ACTIVE' ? 'success' : 'default'}>{s}</Tag>
                              ),
                            },
                            {
                              title: 'Motivo saída',
                              dataIndex: 'endReason',
                              render: (v: string | null) => v ?? '—',
                            },
                            {
                              title: '',
                              width: 140,
                              render: (_, r) =>
                                r.status === 'ACTIVE' ? (
                                  <Button
                                    size="small"
                                    onClick={() => {
                                      let reason = 'DROPPED';
                                      Modal.confirm({
                                        title: 'Encerrar matrícula',
                                        content: (
                                          <Select
                                            style={{ width: '100%', marginTop: 12 }}
                                            defaultValue="DROPPED"
                                            options={END_REASON_OPTS}
                                            onChange={(v) => {
                                              reason = v;
                                            }}
                                          />
                                        ),
                                        onOk: async () => {
                                          try {
                                            await api.updateEnrollment(String(r.id), {
                                              status: 'ENDED',
                                              endedAt: dayjs().format('YYYY-MM-DD'),
                                              endReason: reason,
                                            });
                                            message.success('Matrícula encerrada');
                                            if (selectedId) await loadDetail(selectedId);
                                          } catch (e) {
                                            message.error(e instanceof Error ? e.message : 'Erro');
                                          }
                                        },
                                      });
                                    }}
                                  >
                                    Encerrar
                                  </Button>
                                ) : null,
                            },
                          ]}
                        />
                        {candidates.length > 0 && (
                          <Select
                            style={{ minWidth: 260 }}
                            placeholder="Matricular aluno…"
                            options={candidates.map((s) => ({
                              value: String(s.id),
                              label: String(s.fullName),
                            }))}
                            onChange={async (studentId: string) => {
                              if (!selectedId) return;
                              try {
                                await api.enroll(
                                  selectedId,
                                  studentId,
                                  dayjs().format('YYYY-MM-DD'),
                                );
                                message.success('Aluno matriculado');
                                await loadDetail(selectedId);
                              } catch (e) {
                                message.error(e instanceof Error ? e.message : 'Erro');
                              }
                            }}
                          />
                        )}
                      </Space>
                    ),
                  },
                  {
                    key: 'attendance',
                    label: 'Chamada',
                    children: (
                      <AttendancePanel
                        classGroupId={selectedId!}
                        enrollments={activeEns}
                        defaultDuration={
                          typeof selected.durationMinutes === 'number'
                            ? selected.durationMinutes
                            : 60
                        }
                      />
                    ),
                  },
                  {
                    key: 'assess',
                    label: 'Avaliação',
                    children: (
                      <AssessmentPanel
                        classGroupId={selectedId!}
                        enrollments={activeEns}
                      />
                    ),
                  },
                ]}
              />
            </div>
          )}
        </>
      )}

      <Modal
        title="Nova turma"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form
          layout="vertical"
          requiredMark={false}
          initialValues={{ durationMinutes: 60 }}
          onFinish={async (v: {
            name: string;
            instrumentOrSubject?: string;
            teacherId?: string;
            durationMinutes?: number;
            startsAtLocal?: string;
          }) => {
            try {
              const payload: Row = {
                name: v.name,
                instrumentOrSubject: v.instrumentOrSubject || null,
                durationMinutes: v.durationMinutes ?? 60,
                startsAtLocal: v.startsAtLocal || null,
              };
              if (v.teacherId) payload.teacherId = v.teacherId;
              const created = await api.createClassGroup(payload);
              message.success('Turma criada');
              setCreateOpen(false);
              await loadGroups();
              setSelectedId(String(created.id));
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          <Form.Item name="name" label="Nome da turma" rules={[{ required: true }]}>
            <Input placeholder="Ex.: Violão iniciante" />
          </Form.Item>
          <Form.Item name="instrumentOrSubject" label="Instrumento / matéria">
            <Input placeholder="Ex.: Violão" />
          </Form.Item>
          <Form.Item name="startsAtLocal" label="Horário de início">
            <Input placeholder="Ex.: 14:00" />
          </Form.Item>
          <Form.Item
            name="durationMinutes"
            label="Duração (minutos)"
            rules={[{ required: true }]}
          >
            <InputNumber min={15} max={480} style={{ width: '100%' }} />
          </Form.Item>
          {api.isStaff && (
            <Form.Item name="teacherId" label="Professor responsável">
              <Select
                allowClear
                placeholder="Selecione"
                options={teachers.map((t) => ({
                  value: String(t.id),
                  label: `${t.displayName} (${t.roleLabel})`,
                }))}
              />
            </Form.Item>
          )}
          <Button type="primary" htmlType="submit" block>
            Criar turma
          </Button>
        </Form>
      </Modal>
    </div>
  );
}

function AttendancePanel({
  classGroupId,
  enrollments,
  defaultDuration,
}: {
  classGroupId: string;
  enrollments: Row[];
  defaultDuration: number;
}) {
  const [sessionDate, setSessionDate] = useState(dayjs());
  const [sessionStatus, setSessionStatus] = useState('HELD');
  const [statusReason, setStatusReason] = useState('');
  const [content, setContent] = useState('');
  const [notes, setNotes] = useState('');
  const [duration, setDuration] = useState(defaultDuration);
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [dayHint, setDayHint] = useState<Row | null>(null);

  useEffect(() => {
    setDuration(defaultDuration);
  }, [defaultDuration]);

  useEffect(() => {
    const init: Record<string, string> = {};
    for (const e of enrollments) init[String(e.studentId)] = 'PRESENT';
    setStatusMap(init);
  }, [enrollments]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const info = await api.calendarDay(sessionDate.format('YYYY-MM-DD'), classGroupId);
        if (cancelled) return;
        setDayHint(info);
        if (!info.isSchoolDay) {
          const holidayOrPause = Boolean(info.isHoliday || info.isRecess);
          if (holidayOrPause && sessionStatus === 'HELD') {
            setSessionStatus('HOLIDAY');
            const marks = (info.marks as Row[] | undefined) ?? [];
            const label =
              marks.map((m) => String(m.name)).filter(Boolean).join(' · ') ||
              String(info.label ?? 'Dia não letivo');
            setStatusReason((prev) => prev || label);
          }
        }
      } catch {
        if (!cancelled) setDayHint(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionDate, classGroupId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!enrollments.length && sessionStatus === 'HELD') {
    return (
      <EmptyState
        title="Sem alunos ativos"
        description="Matricule alunos nesta turma para registrar a chamada."
      />
    );
  }

  const onDateChange = (d: Dayjs | null) => {
    if (!d) return;
    setSessionDate(d);
    setSessionStatus('HELD');
    setStatusReason('');
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Space wrap>
        <DatePicker value={sessionDate} onChange={onDateChange} />
        <Select
          style={{ width: 160 }}
          options={SESSION_OPTS}
          value={sessionStatus}
          onChange={setSessionStatus}
        />
        <InputNumber
          min={15}
          max={480}
          value={duration}
          onChange={(v) => setDuration(typeof v === 'number' ? v : defaultDuration)}
          addonAfter="min"
        />
      </Space>
      {dayHint && !dayHint.isSchoolDay && (
        <Alert
          type={dayHint.isRecess ? 'warning' : 'info'}
          showIcon
          message={
            dayHint.isRecess
              ? `Pausa de serviço neste dia: ${String(dayHint.label)}`
              : `Dia não letivo (Osasco/SP): ${String(dayHint.label)}`
          }
          description={
            dayHint.isRecess
              ? 'A pausa deve constar na lista de presença. Status sugerido: Feriado/pausa.'
              : 'Fim de semana ou feriado. Status sugerido: Feriado.'
          }
        />
      )}
      {sessionStatus !== 'HELD' && (
        <Input
          placeholder="Motivo (cancelamento / feriado / pausa de serviço / reposição)"
          value={statusReason}
          onChange={(e) => setStatusReason(e.target.value)}
        />
      )}
      <Input.TextArea
        rows={2}
        placeholder="Conteúdo / atividade desenvolvida"
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      <Input.TextArea
        rows={2}
        placeholder="Observações da aula (opcional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      {sessionStatus === 'HELD' && (
        <Table
          size="middle"
          rowKey={(r) => String(r.studentId)}
          dataSource={enrollments}
          pagination={false}
          columns={[
            {
              title: 'Aluno',
              render: (_, r) =>
                String((r.student as Row | undefined)?.fullName ?? r.studentId),
            },
            {
              title: 'Presença',
              width: 160,
              render: (_, r) => (
                <Select
                  style={{ width: 140 }}
                  options={ATT_OPTS}
                  value={statusMap[String(r.studentId)]}
                  onChange={(v) =>
                    setStatusMap((m) => ({ ...m, [String(r.studentId)]: v }))
                  }
                />
              ),
            },
            {
              title: 'Nota individual',
              render: (_, r) => (
                <Input
                  placeholder="Opcional"
                  value={noteMap[String(r.studentId)] ?? ''}
                  onChange={(e) =>
                    setNoteMap((m) => ({ ...m, [String(r.studentId)]: e.target.value }))
                  }
                />
              ),
            },
          ]}
        />
      )}
      <Button
        type="primary"
        onClick={async () => {
          try {
            await api.createAttendance(classGroupId, {
              sessionDate: sessionDate.format('YYYY-MM-DD'),
              status: sessionStatus,
              statusReason: statusReason || null,
              content: content || null,
              notes: notes || null,
              durationMinutes: duration,
              records:
                sessionStatus === 'HELD'
                  ? enrollments.map((e) => ({
                      studentId: e.studentId,
                      status: statusMap[String(e.studentId)] ?? 'PRESENT',
                      notes: noteMap[String(e.studentId)] || null,
                    }))
                  : [],
            });
            message.success('Chamada salva');
          } catch (e) {
            message.error(e instanceof Error ? e.message : 'Erro');
          }
        }}
      >
        Salvar chamada
      </Button>
    </Space>
  );
}

function AssessmentPanel({
  classGroupId,
  enrollments,
}: {
  classGroupId: string;
  enrollments: Row[];
}) {
  if (!enrollments.length) {
    return (
      <EmptyState
        title="Sem alunos para avaliar"
        description="É preciso ter matrículas ativas para registrar avaliações."
      />
    );
  }

  return (
    <Form
      layout="vertical"
      requiredMark={false}
      style={{ maxWidth: 480 }}
      onFinish={async (v: {
        studentId: string;
        assessedAt: dayjs.Dayjs;
        score?: number;
        rubricLabel?: string;
        comment: string;
      }) => {
        try {
          await api.createAssessment({
            studentId: v.studentId,
            classGroupId,
            assessedAt: v.assessedAt.format('YYYY-MM-DD'),
            score: v.score ?? null,
            rubricLabel: v.rubricLabel || null,
            comment: v.comment,
          });
          message.success('Avaliação registrada');
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Erro');
        }
      }}
    >
      <Form.Item name="studentId" label="Aluno" rules={[{ required: true }]}>
        <Select
          options={enrollments.map((e) => ({
            value: String(e.studentId),
            label: String((e.student as Row | undefined)?.fullName ?? e.studentId),
          }))}
        />
      </Form.Item>
      <Form.Item
        name="assessedAt"
        label="Data"
        initialValue={dayjs()}
        rules={[{ required: true }]}
      >
        <DatePicker style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item name="score" label="Nota" initialValue={8}>
        <InputNumber min={0} max={10} step={0.5} style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item name="rubricLabel" label="Rubrica">
        <Input placeholder="Ex.: Ritmo" />
      </Form.Item>
      <Form.Item name="comment" label="Comentário" rules={[{ required: true }]}>
        <Input.TextArea rows={3} placeholder="Como foi o progresso?" />
      </Form.Item>
      <Button type="primary" htmlType="submit">
        Salvar avaliação
      </Button>
    </Form>
  );
}
