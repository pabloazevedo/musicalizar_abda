import { FilePdfOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Col, Row, Select, Space, Spin, Statistic, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { BrandMark } from '../components/BrandMark';
import { ABDA } from '../theme/abdaTheme';

type Row = Record<string, unknown>;

const CURRENT_YEAR = dayjs().year();
const YEARS = Array.from({ length: 4 }, (_, i) => CURRENT_YEAR - i);

export function PublicTransparencyPage() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [data, setData] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    api
      .publicTransparency(year)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [year]);

  const below = Number(data?.suppressedBelow ?? 5);
  const show = (v: unknown) => (v === null || v === undefined ? `< ${below}` : String(v));
  const bucketRows = (obj: unknown) =>
    Object.entries((obj as Row) ?? {}).map(([label, value]) => ({ label, value }));

  return (
    <div style={{ minHeight: '100vh', background: '#f5f7fb' }}>
      <header style={{ background: ABDA.primary, padding: '20px clamp(16px, 5vw, 48px)' }}>
        <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
          <BrandMark variant="white" height={48} />
          <Link to="/login" style={{ color: 'rgba(255,255,255,0.8)' }}>
            Acesso da equipe
          </Link>
        </Space>
      </header>

      <main style={{ maxWidth: 1080, margin: '0 auto', padding: 'clamp(16px, 4vw, 40px)' }}>
        <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }} wrap>
          <div>
            <Typography.Title level={2} style={{ margin: 0, color: ABDA.primary, fontFamily: 'var(--font-display)' }}>
              Transparência — Musicalizar
            </Typography.Title>
            <Typography.Text type="secondary">
              Resultados agregados das aulas de música do Instituto Abda em Osasco/SP.
            </Typography.Text>
          </div>
          <Space>
            <Select value={year} onChange={setYear} options={YEARS.map((y) => ({ value: y, label: String(y) }))} />
            <Button icon={<FilePdfOutlined />} href={api.publicTransparencyPdfUrl(year)} target="_blank">
              PDF
            </Button>
          </Space>
        </Space>

        {error && <Alert type="error" showIcon message={error} />}
        {!data && !error && <Spin />}

        {data && (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Row gutter={[12, 12]}>
              <Col xs={12} md={6}>
                <Card>
                  <Statistic title="Beneficiários atendidos" value={show(data.uniqueBeneficiaries)} />
                </Card>
              </Col>
              <Col xs={12} md={6}>
                <Card>
                  <Statistic title="Aulas realizadas" value={Number(data.heldSessions ?? 0)} />
                </Card>
              </Col>
              <Col xs={12} md={6}>
                <Card>
                  <Statistic title="Horas de aula" value={Number(data.hoursOffered ?? 0)} suffix="h" />
                </Card>
              </Col>
              <Col xs={12} md={6}>
                <Card>
                  <Statistic
                    title="Frequência média"
                    value={data.avgFrequencyPct === null ? '—' : `${String(data.avgFrequencyPct)}%`}
                  />
                </Card>
              </Col>
            </Row>

            <Card title="Turmas por instrumento" size="small">
              <Space wrap>
                {bucketRows(data.activeClassesByInstrument).map((r) => (
                  <Tag key={r.label} color="blue">
                    {r.label}: {String(r.value)}
                  </Tag>
                ))}
              </Space>
            </Card>

            <Row gutter={[12, 12]}>
              <Col xs={24} md={10}>
                <Table
                  size="small"
                  title={() => 'Faixa etária'}
                  rowKey="label"
                  pagination={false}
                  dataSource={bucketRows(data.ageBuckets)}
                  columns={[
                    { title: 'Faixa', dataIndex: 'label' },
                    { title: 'Beneficiários', dataIndex: 'value', render: show },
                  ]}
                />
              </Col>
              <Col xs={24} md={14}>
                <Table
                  size="small"
                  title={() => 'Território (bairro)'}
                  rowKey="label"
                  pagination={{ pageSize: 10 }}
                  dataSource={bucketRows(data.territoryBuckets)}
                  columns={[
                    { title: 'Bairro', dataIndex: 'label' },
                    { title: 'Beneficiários', dataIndex: 'value', render: show },
                  ]}
                />
              </Col>
            </Row>

            <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
              Dados agregados e sem identificação. Contagens entre 1 e {below - 1} aparecem como “&lt; {below}” para
              proteger crianças e adolescentes (LGPD art. 14 e ECA).{' '}
              {Object.values((data.criteria as Row) ?? {}).map(String).join(' ')} Atualizado até{' '}
              {dayjs(String(data.periodEnd)).format('DD/MM/YYYY')}.
            </Typography.Paragraph>
          </Space>
        )}
      </main>
    </div>
  );
}
