import { EditOutlined, PlusOutlined, TeamOutlined } from '@ant-design/icons';
import { Button, Space, Table, Tag, message } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

type Row = Record<string, unknown>;

export function StudentsPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        setRows(await api.listStudents());
      } catch (e) {
        message.error(e instanceof Error ? e.message : 'Erro ao carregar alunos');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div>
      <PageHeader
        title="Alunos"
        subtitle="Lista de estudantes cadastrados no seu escopo."
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/alunos/novo')}>
            Novo aluno
          </Button>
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
          <Table
            loading={loading}
            rowKey={(r) => String(r.id)}
            dataSource={rows}
            columns={[
              {
                title: 'Nome',
                dataIndex: 'fullName',
                render: (v: string) => <strong>{v}</strong>,
              },
              { title: 'Idade', dataIndex: 'age', width: 72 },
              { title: 'CPF', dataIndex: 'cpf' },
              { title: 'Curso/Oficina', dataIndex: 'courseOrWorkshop' },
              {
                title: 'Autorização',
                dataIndex: 'studyAuthorized',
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
                title: 'WhatsApp',
                dataIndex: 'whatsappOptIn',
                render: (v: boolean) =>
                  v ? (
                    <Tag color="success">
                      <span className="abda-status-dot abda-status-dot--on" />
                      Opt-in
                    </Tag>
                  ) : (
                    <Tag>
                      <span className="abda-status-dot abda-status-dot--off" />
                      Sem opt-in
                    </Tag>
                  ),
              },
              {
                title: '',
                key: 'actions',
                width: 110,
                render: (_, r) => (
                  <Space>
                    <Button
                      type="link"
                      icon={<EditOutlined />}
                      onClick={() => navigate(`/alunos/${String(r.id)}/editar`)}
                    >
                      Editar
                    </Button>
                  </Space>
                ),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
