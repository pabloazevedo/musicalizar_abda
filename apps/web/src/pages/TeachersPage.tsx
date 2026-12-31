import { EditOutlined, PlusOutlined, SearchOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Grid, Input, Segmented, Table, Tag, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, type TeacherSummary } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { canEditTeacher, errorText, initials, loadActiveClasses, type TeacherClass } from './teachers/teacherForm';

type StatusFilter = 'all' | 'active' | 'inactive';
const PAGE_SIZE = 10;

const roleTag = (label: string) => <Tag color="blue">{label}</Tag>;
const statusTag = (active: boolean) => (active ? <Tag color="success">Ativo</Tag> : <Tag>Inativo</Tag>);
const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const editPath = (t: TeacherSummary) => `/professores/${t.id}/editar`;

export function TeachersPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const compact = Grid.useBreakpoint().md === false;
  const highlightId = (location.state as { highlightId?: string } | null)?.highlightId;

  const [rows, setRows] = useState<TeacherSummary[]>([]);
  const [classes, setClasses] = useState<TeacherClass[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [teachers, groups] = await Promise.all([api.listTeachers(), loadActiveClasses().catch(() => null)]);
      setRows(teachers);
      setClasses(groups);
      const index = teachers.findIndex((t) => t.id === highlightId);
      if (index >= 0) setPage(Math.floor(index / PAGE_SIZE) + 1);
    } catch (e) {
      setLoadError(errorText(e, 'Erro desconhecido'));
    } finally {
      setLoading(false);
    }
  }, [highlightId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return rows.filter(
      (r) =>
        (status === 'all' || r.isActive === (status === 'active')) &&
        (!q || normalize(`${r.displayName} ${r.email}`).includes(q)),
    );
  }, [rows, query, status]);

  const activeCount = rows.filter((r) => r.isActive).length;
  const openCreate = () => navigate('/professores/novo');
  const clearFilters = () => {
    setQuery('');
    setStatus('all');
    setPage(1);
  };

  const classCount = (t: TeacherSummary) => {
    if (!classes) return '—';
    const n = classes.filter((c) => c.teacherId === t.id).length;
    return n === 0 ? 'Nenhuma turma' : n === 1 ? '1 turma' : `${n} turmas`;
  };

  const editButton = (r: TeacherSummary) => {
    const locked = !canEditTeacher(r);
    const button = (
      <Button
        type="link"
        size="small"
        icon={<EditOutlined aria-hidden />}
        disabled={locked}
        aria-label={`Editar ${r.displayName}`}
        onClick={() => navigate(editPath(r))}
      >
        Editar
      </Button>
    );
    return locked ? (
      <Tooltip title="Somente um Analista de Sistemas altera esta conta" trigger={['hover', 'click']}>
        <span>{button}</span>
      </Tooltip>
    ) : (
      button
    );
  };

  const columns: ColumnsType<TeacherSummary> = [
    {
      title: 'Professor',
      key: 'name',
      render: (_, r) => (
        <div className={`abda-teacher-cell${r.isActive ? '' : ' is-inactive'}`}>
          <span className="abda-teacher-avatar" aria-hidden>
            {initials(r.displayName)}
          </span>
          <div className="abda-teacher-cell__copy">
            <div>
              {canEditTeacher(r) ? (
                <Link to={editPath(r)}>
                  <strong>{r.displayName}</strong>
                </Link>
              ) : (
                <strong>{r.displayName}</strong>
              )}
              {r.id === user?.id && <Tag className="abda-teacher-cell__you">Você</Tag>}
            </div>
            <span className="abda-teacher-cell__meta">{r.email}</span>
            {compact && (
              <>
                <div className="abda-teacher-cell__tags">
                  {roleTag(r.roleLabel)}
                  {statusTag(r.isActive)}
                </div>
                <span className="abda-teacher-cell__meta">{classCount(r)}</span>
                <div style={{ marginLeft: -8 }}>{editButton(r)}</div>
              </>
            )}
          </div>
        </div>
      ),
    },
  ];
  if (!compact) {
    columns.push(
      { title: 'Papel', dataIndex: 'roleLabel', render: roleTag },
      { title: 'Turmas ativas', key: 'classes', render: (_, r) => classCount(r) },
      { title: 'Status', dataIndex: 'isActive', render: statusTag },
      { title: 'Ações', key: 'actions', width: 110, align: 'right', render: (_, r) => editButton(r) },
    );
  }

  return (
    <div>
      <PageHeader
        title="Professores"
        subtitle="Quem dá aula no instituto e o acesso de cada pessoa ao sistema."
        extra={
          <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={openCreate}>
            Novo professor
          </Button>
        }
      />

      {loadError ? (
        <Alert
          type="error"
          showIcon
          message="Não foi possível carregar os professores"
          description={loadError}
          action={
            <Button size="small" onClick={() => void reload()}>
              Tentar novamente
            </Button>
          }
        />
      ) : !loading && rows.length === 0 ? (
        <EmptyState
          icon={<UserOutlined />}
          title="Nenhum professor"
          description="Cadastre quem pode ser responsável por turmas."
          actionLabel="Novo professor"
          onAction={openCreate}
        />
      ) : (
        <div className="abda-surface-panel abda-teacher-list">
          <div className="abda-teacher-filters">
            <Input
              allowClear
              prefix={<SearchOutlined aria-hidden />}
              placeholder="Buscar por nome ou e-mail"
              aria-label="Buscar professor"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
            <Segmented<StatusFilter>
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
              options={[
                { value: 'all', label: `Todos (${rows.length})` },
                { value: 'active', label: `Ativos (${activeCount})` },
                { value: 'inactive', label: `Inativos (${rows.length - activeCount})` },
              ]}
            />
          </div>
          <Table<TeacherSummary>
            loading={loading}
            rowKey="id"
            dataSource={filtered}
            columns={columns}
            showHeader={!compact}
            rowClassName={(r) => (r.id === highlightId ? 'abda-students__row--flash' : '')}
            pagination={{ current: page, pageSize: PAGE_SIZE, onChange: setPage, hideOnSinglePage: true }}
            locale={{
              emptyText: loading ? (
                ' '
              ) : (
                <div className="abda-teacher-noresults">
                  <p>Nenhum professor encontrado com esses filtros.</p>
                  <Button onClick={clearFilters}>Limpar filtros</Button>
                </div>
              ),
            }}
          />
        </div>
      )}
    </div>
  );
}
