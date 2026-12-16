import { EditOutlined, FormOutlined } from '@ant-design/icons';
import { Button, Space, Table, Tag, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { ABDA } from '../theme/abdaTheme';

type Row = Record<string, unknown>;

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

type Props = {
  studentId: string;
};

export function StudentAssessmentsBlock({ studentId }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listAssessments({ studentId });
      setRows(data.slice(0, 12));
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void load().catch((e: Error) => message.error(e.message));
  }, [load]);

  return (
    <div className="abda-surface-panel" style={{ marginTop: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <Typography.Text strong style={{ color: ABDA.primary, fontSize: 15 }}>
            Últimas avaliações
          </Typography.Text>
          <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0' }}>
            Registros pedagógicos deste aluno em todas as turmas.
          </Typography.Paragraph>
        </div>
        <Space>
          <Button icon={<FormOutlined />} onClick={() => void load()}>
            Atualizar
          </Button>
        </Space>
      </div>

      <Table
        style={{ marginTop: 12 }}
        size="small"
        loading={loading}
        rowKey={(r) => String(r.id)}
        dataSource={rows}
        pagination={false}
        locale={{ emptyText: 'Nenhuma avaliação registrada ainda.' }}
        scroll={{ x: true }}
        columns={[
          {
            title: 'Data',
            dataIndex: 'assessedAt',
            width: 110,
            render: (v) => formatDate(v),
          },
          {
            title: 'Turma',
            render: (_, r) => {
              const name = r.classGroupName ? String(r.classGroupName) : null;
              const cgId = r.classGroupId ? String(r.classGroupId) : null;
              if (name && cgId) {
                return (
                  <Link to="/turmas" state={{ selectedClassId: cgId }}>
                    {name}
                  </Link>
                );
              }
              return name ?? '—';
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
            width: 100,
            render: (_, r) => {
              const cgId = r.classGroupId ? String(r.classGroupId) : null;
              if (!cgId) return null;
              return (
                <Link to="/turmas" state={{ selectedClassId: cgId }}>
                  <EditOutlined /> Turma
                </Link>
              );
            },
          },
        ]}
      />
    </div>
  );
}
