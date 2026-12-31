import { ReadOutlined } from '@ant-design/icons';
import { Button, ConfigProvider, Select, Tabs, Tag, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { readableStatusTheme } from '../theme/abdaTheme';
import { AssessmentPanel } from './AssessmentPanel';
import { AttendancePanel } from './AttendancePanel';
import { EnrollmentsPanel } from './EnrollmentsPanel';

type Row = Record<string, unknown>;

export function ClassesPage() {
  return (
    <ConfigProvider theme={readableStatusTheme}>
      <ClassesContent />
    </ConfigProvider>
  );
}

function ClassesContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const [groups, setGroups] = useState<Row[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [enrollments, setEnrollments] = useState<Row[]>([]);
  const [students, setStudents] = useState<Row[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);

  const loadGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      const data = await api.listClassGroups();
      setGroups(data);
      const fromCreate = (location.state as { selectedClassId?: string } | null)?.selectedClassId;
      setSelectedId((prev) => {
        if (fromCreate && data.some((g) => String(g.id) === fromCreate)) return fromCreate;
        return prev ?? (data[0] ? String(data[0].id) : null);
      });
    } finally {
      setLoadingGroups(false);
    }
  }, [location.state]);

  const loadDetail = useCallback(async (id: string) => {
    const [ens, sts] = await Promise.all([api.listEnrollments(id), api.listStudents()]);
    setEnrollments(ens);
    setStudents(sts);
  }, []);

  useEffect(() => {
    void loadGroups().catch((e: Error) => message.error(e.message));
  }, [loadGroups]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId).catch((e: Error) => message.error(e.message));
  }, [selectedId, loadDetail]);

  const selected = groups.find((g) => String(g.id) === selectedId);

  return (
    <div>
      <PageHeader
        title="Turmas"
        subtitle="Escolha a turma e cuide de matrícula, chamada e avaliação."
        extra={
          <Button type="primary" onClick={() => navigate('/turmas/nova')}>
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
          onAction={() => navigate('/turmas/nova')}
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
                {selected.instrumentOrSubject ? (
                  <Tag style={{ marginLeft: 10 }}>{String(selected.instrumentOrSubject)}</Tag>
                ) : null}
              </div>
              <Tabs
                items={[
                  {
                    key: 'enroll',
                    label: `Matrículas (${enrollments.filter((e) => e.status === 'ACTIVE').length})`,
                    children: (
                      <EnrollmentsPanel
                        classGroupId={selectedId!}
                        className={String(selected.name)}
                        maxStudents={
                          typeof selected.maxStudents === 'number'
                            ? selected.maxStudents
                            : null
                        }
                        enrollments={enrollments}
                        students={students}
                        allGroups={groups}
                        onChanged={async () => {
                          if (selectedId) await loadDetail(selectedId);
                        }}
                      />
                    ),
                  },
                  {
                    key: 'attendance',
                    label: 'Chamada',
                    children: (
                      <AttendancePanel
                        classGroupId={selectedId!}
                        className={String(selected.name)}
                        enrollments={enrollments}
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
                        className={String(selected.name)}
                        enrollments={enrollments}
                      />
                    ),
                  },
                ]}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
