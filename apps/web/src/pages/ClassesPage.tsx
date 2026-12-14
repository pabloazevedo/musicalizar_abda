import {
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Typography,
  message,
} from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

type Row = Record<string, unknown>;

const ATT_OPTS = [
  { value: 'PRESENT', label: 'Presente' },
  { value: 'ABSENT', label: 'Falta' },
  { value: 'LATE', label: 'Atraso' },
  { value: 'EXCUSED', label: 'Justificada' },
];

export function ClassesPage() {
  const [groups, setGroups] = useState<Row[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [enrollments, setEnrollments] = useState<Row[]>([]);
  const [students, setStudents] = useState<Row[]>([]);
  const [teachers, setTeachers] = useState<Row[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  const loadGroups = useCallback(async () => {
    const data = await api.listClassGroups();
    setGroups(data);
    if (!selectedId && data[0]) setSelectedId(String(data[0].id));
  }, [selectedId]);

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
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space style={{ width: '100%', justifyContent: 'space-between' }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Turmas
        </Typography.Title>
        <Button type="primary" onClick={() => setCreateOpen(true)}>
          Nova turma
        </Button>
      </Space>

      <Select
        style={{ minWidth: 320 }}
        placeholder="Selecionar turma"
        value={selectedId ?? undefined}
        onChange={setSelectedId}
        options={groups.map((g) => ({
          value: String(g.id),
          label: `${g.name}${g.instrumentOrSubject ? ` · ${g.instrumentOrSubject}` : ''}`,
        }))}
      />

      {selected && (
        <Card title={String(selected.name)}>
          <Tabs
            items={[
              {
                key: 'enroll',
                label: 'Matrículas',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }}>
                    <Table
                      rowKey={(r) => String(r.id)}
                      dataSource={enrollments}
                      pagination={false}
                      columns={[
                        {
                          title: 'Aluno',
                          render: (_, r) =>
                            String((r.student as Row | undefined)?.fullName ?? r.studentId),
                        },
                        { title: 'Status', dataIndex: 'status' },
                      ]}
                    />
                    <Space wrap>
                      <Select
                        style={{ minWidth: 240 }}
                        placeholder="Matricular aluno"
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
                            message.success('Matriculado');
                            await loadDetail(selectedId);
                          } catch (e) {
                            message.error(e instanceof Error ? e.message : 'Erro');
                          }
                        }}
                      />
                    </Space>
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
        </Card>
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
          onFinish={async (v: {
            name: string;
            instrumentOrSubject?: string;
            teacherId?: string;
          }) => {
            try {
              const payload: Row = {
                name: v.name,
                instrumentOrSubject: v.instrumentOrSubject || null,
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
          <Form.Item name="name" label="Nome" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="instrumentOrSubject" label="Instrumento / matéria">
            <Input />
          </Form.Item>
          {api.isStaff && (
            <Form.Item name="teacherId" label="Professor">
              <Select
                allowClear
                options={teachers.map((t) => ({
                  value: String(t.id),
                  label: `${t.displayName} (${t.roleLabel})`,
                }))}
              />
            </Form.Item>
          )}
          <Button type="primary" htmlType="submit" block>
            Criar
          </Button>
        </Form>
      </Modal>
    </Space>
  );
}

function AttendancePanel({
  classGroupId,
  enrollments,
}: {
  classGroupId: string;
  enrollments: Row[];
}) {
  const [sessionDate, setSessionDate] = useState(dayjs());
  const [notes, setNotes] = useState('');
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const init: Record<string, string> = {};
    for (const e of enrollments) init[String(e.studentId)] = 'PRESENT';
    setStatusMap(init);
  }, [enrollments]);

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <DatePicker value={sessionDate} onChange={(d) => d && setSessionDate(d)} />
      <Input.TextArea
        rows={2}
        placeholder="Observações da sessão"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <Table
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
            title: 'Status',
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
            title: 'Nota',
            render: (_, r) => (
              <Input
                value={noteMap[String(r.studentId)] ?? ''}
                onChange={(e) =>
                  setNoteMap((m) => ({ ...m, [String(r.studentId)]: e.target.value }))
                }
              />
            ),
          },
        ]}
      />
      <Button
        type="primary"
        disabled={!enrollments.length}
        onClick={async () => {
          try {
            await api.createAttendance(classGroupId, {
              sessionDate: sessionDate.format('YYYY-MM-DD'),
              notes: notes || null,
              records: enrollments.map((e) => ({
                studentId: e.studentId,
                status: statusMap[String(e.studentId)] ?? 'PRESENT',
                notes: noteMap[String(e.studentId)] || null,
              })),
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
  return (
    <Form
      layout="vertical"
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
          message.success('Avaliação salva');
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
        <DatePicker />
      </Form.Item>
      <Form.Item name="score" label="Nota" initialValue={8}>
        <InputNumber min={0} max={10} step={0.5} />
      </Form.Item>
      <Form.Item name="rubricLabel" label="Rubrica">
        <Input />
      </Form.Item>
      <Form.Item name="comment" label="Comentário" rules={[{ required: true }]}>
        <Input.TextArea rows={3} />
      </Form.Item>
      <Button type="primary" htmlType="submit">
        Salvar avaliação
      </Button>
    </Form>
  );
}
