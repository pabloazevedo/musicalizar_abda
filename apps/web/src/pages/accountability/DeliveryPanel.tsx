import { FileWordOutlined, FileZipOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { Alert, Button, Card, DatePicker, Form, Select, Space, Typography, message } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { api } from '../../api/client';

type GroupOption = { value: string; label: string };
type Values = { range: [Dayjs, Dayjs]; classGroupId?: string };

export function DeliveryPanel({
  groupOptions,
  signing,
}: {
  groupOptions: GroupOption[];
  signing: { configured: boolean; subject?: string | null };
}) {
  const [form] = Form.useForm<Values>();
  const [busy, setBusy] = useState<'docx' | 'zip' | null>(null);

  const run = async (kind: 'docx' | 'zip') => {
    const v = await form.validateFields();
    const params = {
      from: v.range[0].format('YYYY-MM-DD'),
      to: v.range[1].format('YYYY-MM-DD'),
      classGroupId: v.classGroupId,
    };
    setBusy(kind);
    try {
      if (kind === 'docx') {
        await api.downloadExecutionReport(params);
        message.success('Rascunho do relatório gerado');
      } else {
        await api.downloadDeliveryPackage(params);
        message.success('Pacote de prestação de contas gerado');
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Form
        form={form}
        layout="vertical"
        style={{ maxWidth: 520 }}
        initialValues={{ range: [dayjs().startOf('month'), dayjs()] }}
      >
        <Form.Item name="range" label="Período" rules={[{ required: true }]} extra="Máximo de 12 meses por pacote.">
          <DatePicker.RangePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
        </Form.Item>
        <Form.Item name="classGroupId" label="Turma (opcional)">
          <Select allowClear placeholder="Todas as turmas do seu escopo" options={groupOptions} />
        </Form.Item>
      </Form>

      <Space wrap align="start">
        <Card size="small" style={{ width: 300 }}>
          <Space direction="vertical">
            <Typography.Text strong>
              <FileWordOutlined /> Relatório de execução do objeto
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              DOCX editável com síntese, atividades por turma, público e quadro de metas para preencher.
            </Typography.Text>
            <Button loading={busy === 'docx'} onClick={() => void run('docx')}>
              Baixar DOCX
            </Button>
          </Space>
        </Card>
        <Card size="small" style={{ width: 300 }}>
          <Space direction="vertical">
            <Typography.Text strong>
              <FileZipOutlined /> Pacote de entrega (ZIP)
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Listas e diários por turma/mês, frequência, público, território, indicadores, relatório e manifest.json
              com SHA-256 de cada arquivo.
            </Typography.Text>
            <Button type="primary" loading={busy === 'zip'} onClick={() => void run('zip')}>
              Gerar pacote
            </Button>
          </Space>
        </Card>
      </Space>

      <Alert
        type={signing.configured ? 'success' : 'warning'}
        showIcon
        icon={<SafetyCertificateOutlined />}
        message={
          signing.configured
            ? `PDFs do pacote saem assinados digitalmente (PAdES) — ${signing.subject ?? 'certificado da ONG'}`
            : 'Assinatura digital não configurada — PDFs saem sem assinatura'
        }
        description={
          signing.configured
            ? undefined
            : 'Para assinar, a equipe técnica configura o certificado A1 (e-CNPJ ICP-Brasil) da ONG em PDF_SIGNING_P12_PATH/B64 e PDF_SIGNING_P12_PASSWORD.'
        }
      />
    </Space>
  );
}
