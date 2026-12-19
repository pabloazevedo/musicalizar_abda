import { WarningOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  InputNumber,
  Progress,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';

type Row = Record<string, unknown>;
type GroupOption = { value: string; label: string };

const COMPLETENESS_LABELS: Record<string, string> = {
  birthDate: 'Nascimento',
  phone: 'Telefone',
  address: 'Endereço (bairro + CEP)',
  consent: 'Autorização LGPD/matrícula',
  guardian: 'Responsável (menores)',
};

function pct(v: unknown) {
  return v === null || v === undefined ? '—' : `${String(v)}%`;
}

export function IndicatorsPanel({ groupOptions }: { groupOptions: GroupOption[] }) {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('year'), dayjs()]);
  const [classGroupId, setClassGroupId] = useState<string | undefined>();
  const [threshold, setThreshold] = useState(75);
  const [data, setData] = useState<Row | null>(null);
  const [loading, setLoading] = useState(false);

  const params = useMemo(
    () => ({
      from: range[0].format('YYYY-MM-DD'),
      to: range[1].format('YYYY-MM-DD'),
      classGroupId,
      threshold,
    }),
    [range, classGroupId, threshold],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.indicators(params));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro');
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    void load();
  }, [load]);

  const sessions = (data?.sessions as Row) ?? {};
  const enrollments = (data?.enrollments as Row) ?? {};
  const frequency = (data?.frequency as Row) ?? {};
  const punctuality = (data?.punctuality as Row) ?? {};
  const completeness = (data?.completeness as Row) ?? {};
  const atRisk = (data?.atRisk as Row[]) ?? [];

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Space wrap>
        <DatePicker.RangePicker
          value={range}
          onChange={(v) => v && setRange(v as [Dayjs, Dayjs])}
          format="DD/MM/YYYY"
        />
        <Select
          allowClear
          placeholder="Todas as turmas"
          style={{ minWidth: 220 }}
          options={groupOptions}
          value={classGroupId}
          onChange={setClassGroupId}
        />
        <Space size={4}>
          <Typography.Text type="secondary">Meta de frequência</Typography.Text>
          <InputNumber
            min={1}
            max={100}
            value={threshold}
            onChange={(v) => setThreshold(Number(v) || 75)}
            addonAfter="%"
            style={{ width: 110 }}
          />
        </Space>
        <Button type="primary" loading={loading} onClick={() => void load()}>
          Atualizar
        </Button>
        <Button
          onClick={async () => {
            try {
              await api.downloadIndicatorsPdf(params);
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          PDF executivo
        </Button>
      </Space>

      {data && (
        <>
          <Row gutter={[12, 12]}>
            <Col xs={12} md={6}>
              <Card size="small">
                <Statistic title="Beneficiários atendidos" value={Number(data.uniqueBeneficiaries ?? 0)} />
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card size="small">
                <Statistic
                  title="Aulas realizadas"
                  value={Number(sessions.held ?? 0)}
                  suffix={<Typography.Text type="secondary">/ {String(sessions.cancelled ?? 0)} canc.</Typography.Text>}
                />
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card size="small">
                <Statistic title="Carga horária ofertada" value={Number(data.hoursOffered ?? 0)} suffix="h" />
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card size="small">
                <Statistic title="Horas-aluno" value={Number(data.studentHours ?? 0)} suffix="h" />
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card size="small">
                <Statistic title="Frequência média" value={pct(frequency.avgPct)} />
                <Typography.Text type="secondary">
                  {pct(frequency.aboveThresholdPct)} dos alunos ≥ {threshold}%
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card size="small">
                <Statistic
                  title="Matrículas vigentes"
                  value={Number(enrollments.currentAtEnd ?? 0)}
                  prefix={<Typography.Text type="secondary">{String(enrollments.currentAtStart ?? 0)} →</Typography.Text>}
                />
                <Typography.Text type="secondary">
                  +{String(enrollments.new ?? 0)} ingressos · −{String(enrollments.ended ?? 0)} saídas
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card size="small">
                <Statistic title="Evasão (desistência)" value={pct(enrollments.dropoutRatePct)} />
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card size="small">
                <Statistic title="Chamada lançada em até 2 dias" value={pct(punctuality.onTimePct)} />
                <Typography.Text type="secondary">
                  {String(punctuality.onTime ?? 0)} de {String(punctuality.sessions ?? 0)} aulas
                </Typography.Text>
              </Card>
            </Col>
          </Row>

          {atRisk.length > 0 && (
            <Alert
              type="warning"
              showIcon
              icon={<WarningOutlined />}
              message={`${atRisk.length} aluno(s) com 3+ faltas seguidas — busca ativa recomendada`}
              description={
                <Space wrap size={[4, 4]}>
                  {atRisk.map((r) => (
                    <Tag key={`${String(r.studentId)}-${String(r.classGroupId)}`} color="orange">
                      {String(r.studentName)} · {String(r.classGroupName)} ({String(r.absenceStreak)} faltas)
                    </Tag>
                  ))}
                </Space>
              }
            />
          )}

          <Row gutter={[12, 12]}>
            <Col xs={24} lg={16}>
              <Table
                size="small"
                rowKey={(r) => String(r.classGroupId)}
                dataSource={(data.perClass as Row[]) ?? []}
                pagination={false}
                scroll={{ x: 640 }}
                columns={[
                  { title: 'Turma', dataIndex: 'name' },
                  { title: 'Professor', dataIndex: 'teacherName' },
                  { title: 'Aulas', dataIndex: 'heldSessions', width: 70 },
                  { title: 'Horas', dataIndex: 'hoursOffered', width: 70 },
                  { title: 'Vigentes', dataIndex: 'currentEnrollments', width: 80 },
                  { title: 'Atendidos', dataIndex: 'attended', width: 90 },
                  {
                    title: 'Freq.',
                    dataIndex: 'avgFrequencyPct',
                    width: 80,
                    render: (v: unknown) => pct(v),
                  },
                ]}
              />
            </Col>
            <Col xs={24} lg={8}>
              <Card size="small" title={`Completude cadastral · ${pct(completeness.completePct)}`}>
                {Object.entries((completeness.fields as Row) ?? {}).map(([k, v]) => (
                  <div key={k} style={{ marginBottom: 6 }}>
                    <Typography.Text style={{ fontSize: 12 }}>{COMPLETENESS_LABELS[k] ?? k}</Typography.Text>
                    <Progress percent={Number(v ?? 0)} size="small" />
                  </div>
                ))}
              </Card>
            </Col>
          </Row>

          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
            {Object.values((data.criteria as Row) ?? {}).map(String).join(' · ')}
          </Typography.Paragraph>
        </>
      )}
    </Space>
  );
}
