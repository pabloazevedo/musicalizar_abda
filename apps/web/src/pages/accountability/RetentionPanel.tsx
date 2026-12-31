import { Alert, Button, Card, Col, Popconfirm, Row, Space, Statistic, Table, Tag, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';

type Row = Record<string, unknown>;

export function RetentionPanel() {
  const [data, setData] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const canAnonymize = api.role === 'COORDINATOR';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.retentionReport());
      setSelected([]);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = (data?.totals as Row) ?? {};
  const byYear = Object.entries((data?.retainedUntilByYear as Row) ?? {});

  const anonymize = async () => {
    try {
      const res = await api.anonymizeStudents(selected, false);
      message.success(`${String(res.anonymized)} aluno(s) anonimizado(s)`);
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro');
    }
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Alert
        type="info"
        showIcon
        message={`Guarda de ${String(data?.retentionYears ?? 10)} anos após a última atividade`}
        description={String(data?.rule ?? '')}
      />
      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Em atendimento" value={Number(totals.ACTIVE ?? 0)} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Em guarda" value={Number(totals.RETAINED ?? 0)} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Prazo vencido"
              value={Number(totals.ELIGIBLE ?? 0)}
              valueStyle={Number(totals.ELIGIBLE ?? 0) > 0 ? { color: '#d46b08' } : undefined}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Anonimizados" value={Number(totals.ANONYMIZED ?? 0)} />
          </Card>
        </Col>
      </Row>

      {byYear.length > 0 && (
        <Card size="small" title="Relatório anual — fim da guarda por ano">
          <Space wrap>
            {byYear.map(([year, n]) => (
              <Tag key={year}>
                {year}: {String(n)}
              </Tag>
            ))}
          </Space>
        </Card>
      )}

      <Space wrap>
        <Button onClick={() => void api.downloadRetentionCsv().catch((e: Error) => message.error(e.message))}>
          CSV (sem nomes)
        </Button>
        {canAnonymize && (
          <Popconfirm
            title="Anonimizar os alunos selecionados?"
            description="Remove nome, documentos, contatos e endereço de forma irreversível. A frequência é preservada."
            okText="Anonimizar"
            okButtonProps={{ danger: true }}
            cancelText="Cancelar"
            disabled={selected.length === 0}
            onConfirm={() => void anonymize()}
          >
            <Button danger disabled={selected.length === 0}>
              Anonimizar selecionados ({selected.length})
            </Button>
          </Popconfirm>
        )}
      </Space>
      {!canAnonymize && (
        <Typography.Text type="secondary">Somente a coordenação pode anonimizar.</Typography.Text>
      )}

      <Table
        size="small"
        loading={loading}
        rowKey={(r) => String(r.studentId)}
        dataSource={(data?.eligible as Row[]) ?? []}
        rowSelection={
          canAnonymize
            ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys.map(String)) }
            : undefined
        }
        pagination={{ pageSize: 10 }}
        locale={{ emptyText: 'Nenhum ex-aluno com prazo de guarda vencido.' }}
        columns={[
          { title: 'Aluno', dataIndex: 'fullName' },
          {
            title: 'Última atividade',
            dataIndex: 'lastActivity',
            width: 150,
            render: (v: string) => dayjs(v).format('DD/MM/YYYY'),
          },
          {
            title: 'Guarda até',
            dataIndex: 'retainUntil',
            width: 130,
            render: (v: string) => <Tag color="orange">{dayjs(v).format('DD/MM/YYYY')}</Tag>,
          },
        ]}
      />
    </Space>
  );
}
