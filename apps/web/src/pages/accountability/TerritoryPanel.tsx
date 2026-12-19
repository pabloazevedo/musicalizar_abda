import { Alert, Button, Card, DatePicker, Progress, Space, Table, Tag, Typography, message } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';

type Row = Record<string, unknown>;

export function TerritoryPanel() {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('year'), dayjs()]);
  const [data, setData] = useState<Row | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.territory(range[0].format('YYYY-MM-DD'), range[1].format('YYYY-MM-DD')));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = (data?.rows as Row[]) ?? [];
  const byCras = Object.entries((data?.byCras as Row) ?? {});

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Alert
        type="info"
        showIcon
        message="Bairros normalizados a partir do cadastro (Jd. → Jardim, Vl. → Vila, acentos)."
        description="O CRAS de referência vem da tabela de territórios da API; bairros sem mapeamento aparecem como “Não mapeado”."
      />
      <Space wrap>
        <DatePicker.RangePicker
          value={range}
          onChange={(v) => v && setRange(v as [Dayjs, Dayjs])}
          format="DD/MM/YYYY"
        />
        <Button
          onClick={async () => {
            try {
              await api.downloadTerritoryCsv(range[0].format('YYYY-MM-DD'), range[1].format('YYYY-MM-DD'));
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          CSV
        </Button>
      </Space>
      {byCras.length > 0 && (
        <Card size="small" title={`Por CRAS · ${String(data?.uniqueBeneficiaries ?? 0)} beneficiários`}>
          <Space wrap>
            {byCras.map(([k, v]) => (
              <Tag key={k} color={k === 'Não mapeado' ? 'default' : 'blue'}>
                {k}: {String(v)}
              </Tag>
            ))}
          </Space>
        </Card>
      )}
      <Table
        size="small"
        loading={loading}
        rowKey={(r) => `${String(r.neighborhood)}-${String(r.city)}`}
        dataSource={rows}
        pagination={{ pageSize: 15 }}
        locale={{ emptyText: 'Nenhum beneficiário atendido no período.' }}
        columns={[
          { title: 'Bairro', dataIndex: 'neighborhood' },
          { title: 'Cidade', dataIndex: 'city', width: 140 },
          {
            title: 'CRAS',
            dataIndex: 'cras',
            width: 180,
            render: (v: string) => <Typography.Text type={v === 'Não mapeado' ? 'secondary' : undefined}>{v}</Typography.Text>,
          },
          { title: 'Beneficiários', dataIndex: 'beneficiaries', width: 120 },
          {
            title: 'Participação',
            dataIndex: 'sharePct',
            width: 200,
            render: (v: number) => <Progress percent={v ?? 0} size="small" />,
          },
        ]}
      />
    </Space>
  );
}
