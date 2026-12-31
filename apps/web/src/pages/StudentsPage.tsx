import {
  DownloadOutlined,
  EditOutlined,
  MoreOutlined,
  PlusOutlined,
  ReadOutlined,
  SearchOutlined,
  TeamOutlined,
  WhatsAppOutlined,
} from '@ant-design/icons';
import {
  Button,
  Dropdown,
  Input,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { StudentEnrollModal } from '../components/StudentEnrollModal';
import { ABDA } from '../theme/abdaTheme';

type Row = Record<string, unknown>;
type AuthFilter = 'ALL' | 'OK' | 'PENDING';
type EnrollFilter = 'ALL' | 'WITH' | 'WITHOUT';
type SortMode = 'name' | 'pending' | 'newest';

type ClassChip = {
  enrollmentId?: string;
  classGroupId: string;
  classGroupName?: string | null;
  status: string;
};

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

function currentClasses(row: Row): ClassChip[] {
  const raw = row.currentClasses;
  if (!Array.isArray(raw)) return [];
  return raw as ClassChip[];
}

export function StudentsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrollTarget, setEnrollTarget] = useState<Row | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const qParam = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(qParam);
  const [authFilter, setAuthFilter] = useState<AuthFilter>(
    (searchParams.get('auth') as AuthFilter) || 'ALL',
  );
  const [enrollFilter, setEnrollFilter] = useState<EnrollFilter>(
    (searchParams.get('enroll') as EnrollFilter) || 'ALL',
  );
  const [courseFilter, setCourseFilter] = useState<string>(searchParams.get('course') ?? 'ALL');
  const [whatsappOnly, setWhatsappOnly] = useState(searchParams.get('wa') === '1');
  const [sortMode, setSortMode] = useState<SortMode>(
    (searchParams.get('sort') as SortMode) || 'name',
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.listStudents());
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao carregar alunos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const h = searchParams.get('highlight');
    if (h) {
      setHighlightId(h);
      const t = window.setTimeout(() => setHighlightId(null), 4000);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [searchParams]);

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);

  const syncParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === '' || v === 'ALL' || (k === 'wa' && v === '0')) next.delete(k);
        else next.set(k, v);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const courseOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const c = r.courseOrWorkshop ? String(r.courseOrWorkshop).trim() : '';
      if (c) set.add(c);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [rows]);

  const counts = useMemo(() => {
    let pending = 0;
    let without = 0;
    for (const r of rows) {
      if (!r.studyAuthorized) pending += 1;
      if (!r.hasActiveEnrollment) without += 1;
    }
    return { total: rows.length, pending, without, withClass: rows.length - without };
  }, [rows]);

  const visibleRows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    let list = rows.filter((r) => {
      if (q && !String(r.fullName ?? '').toLocaleLowerCase('pt-BR').includes(q)) return false;
      if (authFilter === 'OK' && !r.studyAuthorized) return false;
      if (authFilter === 'PENDING' && r.studyAuthorized) return false;
      if (enrollFilter === 'WITH' && !r.hasActiveEnrollment) return false;
      if (enrollFilter === 'WITHOUT' && r.hasActiveEnrollment) return false;
      if (courseFilter !== 'ALL') {
        if (String(r.courseOrWorkshop ?? '') !== courseFilter) return false;
      }
      if (whatsappOnly && !r.whatsappOptIn) return false;
      return true;
    });
    list = [...list];
    list.sort((a, b) => {
      if (sortMode === 'pending') {
        const pa = a.studyAuthorized ? 1 : 0;
        const pb = b.studyAuthorized ? 1 : 0;
        if (pa !== pb) return pa - pb;
      }
      if (sortMode === 'newest') {
        const da = dayjs(String(a.createdAt ?? 0)).valueOf();
        const db = dayjs(String(b.createdAt ?? 0)).valueOf();
        return db - da;
      }
      return String(a.fullName ?? '').localeCompare(String(b.fullName ?? ''), 'pt-BR', {
        sensitivity: 'base',
      });
    });
    return list;
  }, [rows, search, authFilter, enrollFilter, courseFilter, whatsappOnly, sortMode]);

  const exportCsv = () => {
    downloadCsv(`alunos-${dayjs().format('YYYY-MM-DD')}.csv`, [
      ['Nome', 'Idade', 'Curso/Oficina', 'Autorização', 'Turmas', 'WhatsApp opt-in'],
      ...visibleRows.map((r) => [
        String(r.fullName ?? ''),
        r.age != null ? String(r.age) : '',
        String(r.courseOrWorkshop ?? ''),
        r.studyAuthorized ? 'Apta' : 'Pendente',
        currentClasses(r)
          .map((c) => `${c.classGroupName ?? c.classGroupId}${c.status === 'PAUSED' ? ' (pausada)' : ''}`)
          .join('; '),
        r.whatsappOptIn ? 'Sim' : 'Não',
      ]),
    ]);
    message.success(`Exportados ${visibleRows.length} aluno(s) — sem CPF nem contatos`);
  };

  const openFicha = (id: string) => navigate(`/alunos/${id}/editar`);

  const columns: ColumnsType<Row> = [
    {
      title: 'Nome',
      dataIndex: 'fullName',
      ellipsis: true,
      render: (v: string, r) => (
        <Space size={6}>
          <button type="button" className="abda-students__name-link" onClick={() => openFicha(String(r.id))}>
            {v}
          </button>
          {r.whatsappOptIn ? (
            <Tooltip title="Opt-in WhatsApp">
              <WhatsAppOutlined style={{ color: ABDA.tertiary, fontSize: 14 }} />
            </Tooltip>
          ) : null}
        </Space>
      ),
    },
    {
      title: 'Idade',
      dataIndex: 'age',
      width: 72,
      render: (v) => (v != null ? v : '—'),
    },
    {
      title: 'Turmas',
      width: 220,
      render: (_, r) => {
        const classes = currentClasses(r);
        if (!classes.length) {
          return <Typography.Text type="secondary">Sem turma</Typography.Text>;
        }
        return (
          <Space size={[4, 4]} wrap>
            {classes.map((c) => (
              <Tag
                key={`${c.classGroupId}-${c.status}`}
                className={`abda-class-tag${c.status === 'PAUSED' ? ' abda-class-tag--paused' : ''}`}
                style={{ marginInlineEnd: 0 }}
              >
                <Link to="/turmas" state={{ selectedClassId: c.classGroupId }}>
                  {c.classGroupName ?? 'Turma'}
                  {c.status === 'PAUSED' ? ' · pausa' : ''}
                </Link>
              </Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: 'Curso',
      dataIndex: 'courseOrWorkshop',
      ellipsis: true,
      responsive: ['md'],
      render: (v) => v || <Typography.Text type="secondary">—</Typography.Text>,
    },
    {
      title: 'Autorização',
      dataIndex: 'studyAuthorized',
      width: 120,
      render: (ok: boolean) =>
        ok ? (
          <Tag color="success">
            <span className="abda-status-dot abda-status-dot--on" />
            Apta
          </Tag>
        ) : (
          <Tag color="warning">
            <span className="abda-status-dot abda-status-dot--off" />
            Pendente
          </Tag>
        ),
    },
    {
      title: '',
      key: 'actions',
      width: 120,
      align: 'right',
      render: (_, r) => (
        <Space size={4}>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openFicha(String(r.id))}>
            Ficha
          </Button>
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'enroll',
                  icon: <ReadOutlined />,
                  label: 'Matricular',
                  disabled: !r.studyAuthorized,
                  onClick: () => setEnrollTarget(r),
                },
                {
                  key: 'turmas',
                  icon: <TeamOutlined />,
                  label: 'Abrir turma',
                  disabled: currentClasses(r).length === 0,
                  onClick: () => {
                    const first = currentClasses(r)[0];
                    if (first) {
                      navigate('/turmas', { state: { selectedClassId: first.classGroupId } });
                    }
                  },
                },
              ],
            }}
          >
            <Button size="small" type="text" icon={<MoreOutlined />} />
          </Dropdown>
        </Space>
      ),
    },
  ];

  return (
    <div className="abda-students">
      <PageHeader
        title="Alunos"
        subtitle="Cadastro, autorização de estudo e matrícula nas turmas."
        extra={
          <Space wrap>
            <Button icon={<DownloadOutlined />} onClick={exportCsv} disabled={!visibleRows.length}>
              Exportar CSV
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/alunos/novo')}>
              Novo aluno
            </Button>
          </Space>
        }
      />

      {!loading && rows.length === 0 ? (
        <EmptyState
          icon={<TeamOutlined />}
          title="Nenhum aluno cadastrado"
          description="Abra a ficha de inscrição para cadastrar o primeiro aluno."
          actionLabel="Novo aluno"
          onAction={() => navigate('/alunos/novo')}
        />
      ) : (
        <div className="abda-surface-panel">
          <div className="abda-students__summary">
            <Space wrap size={[6, 6]}>
              <Tag icon={<TeamOutlined />}>{counts.total} no total</Tag>
              <Tag
                color={counts.pending ? 'warning' : 'default'}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setAuthFilter('PENDING');
                  setSortMode('pending');
                  syncParams({ auth: 'PENDING', sort: 'pending' });
                }}
              >
                {counts.pending} pendente{counts.pending === 1 ? '' : 's'}
              </Tag>
              <Tag
                className="abda-class-tag"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setEnrollFilter('WITH');
                  syncParams({ enroll: 'WITH' });
                }}
              >
                {counts.withClass} com turma
              </Tag>
              <Tag
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setEnrollFilter('WITHOUT');
                  syncParams({ enroll: 'WITHOUT' });
                }}
              >
                {counts.without} sem turma ativa
              </Tag>
            </Space>
          </div>

          <div className="abda-students__toolbar">
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Buscar por nome"
              value={search}
              onChange={(e) => {
                const v = e.target.value;
                setSearch(v);
                syncParams({ q: v.trim() || null });
              }}
              style={{ maxWidth: 260 }}
            />
            <Segmented
              size="small"
              value={authFilter}
              onChange={(v) => {
                const next = v as AuthFilter;
                setAuthFilter(next);
                syncParams({ auth: next });
              }}
              options={[
                { label: 'Todas', value: 'ALL' },
                { label: 'Aptas', value: 'OK' },
                { label: 'Pendentes', value: 'PENDING' },
              ]}
            />
            <Segmented
              size="small"
              value={enrollFilter}
              onChange={(v) => {
                const next = v as EnrollFilter;
                setEnrollFilter(next);
                syncParams({ enroll: next });
              }}
              options={[
                { label: 'Matrícula: todas', value: 'ALL' },
                { label: 'Com turma', value: 'WITH' },
                { label: 'Sem turma', value: 'WITHOUT' },
              ]}
            />
            <Select
              size="small"
              value={courseFilter}
              onChange={(v) => {
                setCourseFilter(v);
                syncParams({ course: v });
              }}
              style={{ minWidth: 160 }}
              options={[
                { value: 'ALL', label: 'Todos os cursos' },
                ...courseOptions.map((c) => ({ value: c, label: c })),
              ]}
            />
            <Segmented
              size="small"
              value={whatsappOnly ? 'WA' : 'ANY'}
              onChange={(v) => {
                const on = v === 'WA';
                setWhatsappOnly(on);
                syncParams({ wa: on ? '1' : '0' });
              }}
              options={[
                { label: 'WhatsApp: todos', value: 'ANY' },
                { label: 'Só opt-in', value: 'WA' },
              ]}
            />
            <Select
              size="small"
              value={sortMode}
              onChange={(v) => {
                setSortMode(v);
                syncParams({ sort: v });
              }}
              style={{ width: 170 }}
              options={[
                { value: 'name', label: 'Ordenar: nome' },
                { value: 'pending', label: 'Ordenar: pendentes' },
                { value: 'newest', label: 'Ordenar: recentes' },
              ]}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {visibleRows.length} na vista
            </Typography.Text>
          </div>

          {authFilter === 'PENDING' && counts.pending > 0 ? (
            <Typography.Paragraph type="secondary" style={{ marginTop: 0, marginBottom: 12 }}>
              Atalho: abra a ficha de cada pendente para completar LGPD e autorização de estudo.
            </Typography.Paragraph>
          ) : null}

          <Table
            size="small"
            loading={loading}
            rowKey={(r) => String(r.id)}
            dataSource={visibleRows}
            columns={columns}
            pagination={
              visibleRows.length > 20
                ? { pageSize: 20, size: 'small', showTotal: (t) => `${t} alunos` }
                : false
            }
            locale={{ emptyText: 'Nenhum aluno neste filtro.' }}
            className="abda-students__table"
            rowClassName={(r) => {
              const parts: string[] = [];
              if (!r.studyAuthorized) parts.push('abda-students__row--pending');
              if (highlightId && String(r.id) === highlightId) parts.push('abda-students__row--flash');
              return parts.join(' ');
            }}
            onRow={(r) => ({
              onDoubleClick: () => openFicha(String(r.id)),
            })}
          />
        </div>
      )}

      <StudentEnrollModal
        open={Boolean(enrollTarget)}
        onClose={() => setEnrollTarget(null)}
        studentId={String(enrollTarget?.id ?? '')}
        studentName={String(enrollTarget?.fullName ?? '')}
        studyAuthorized={Boolean(enrollTarget?.studyAuthorized)}
        onDone={() => {
          void load();
          setEnrollTarget(null);
        }}
      />
    </div>
  );
}
