import { TeamOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Switch, Table, Tag, message } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

type Row = Record<string, unknown>;

export function StudentsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    setLoading(true);
    try {
      setRows(await api.listStudents());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload().catch((e: Error) => message.error(e.message));
  }, []);

  return (
    <div>
      <PageHeader
        title="Alunos"
        subtitle="Cadastre e acompanhe estudantes do seu escopo."
        extra={
          <Button type="primary" onClick={() => setOpen(true)}>
            Novo aluno
          </Button>
        }
      />

      {!loading && rows.length === 0 ? (
        <EmptyState
          icon={<TeamOutlined />}
          title="Nenhum aluno cadastrado"
          description="Inclua o primeiro aluno para matricular em turmas."
          actionLabel="Novo aluno"
          onAction={() => setOpen(true)}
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
              { title: 'CPF', dataIndex: 'cpf' },
              { title: 'Telefone', dataIndex: 'phoneE164' },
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
            ]}
          />
        </div>
      )}

      <Modal
        title="Novo aluno"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnClose
        width={520}
      >
        <Form
          layout="vertical"
          requiredMark={false}
          initialValues={{ phoneE164: '+55', whatsappOptIn: true }}
          onFinish={async (v) => {
            try {
              await api.createStudent({
                ...v,
                birthDate: v.birthDate || dayjs('2012-01-01').format('YYYY-MM-DD'),
                guardianName: v.guardianName || null,
                guardianPhoneE164: v.guardianPhoneE164 || null,
              });
              message.success('Aluno criado');
              setOpen(false);
              await reload();
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          <Form.Item name="fullName" label="Nome completo" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="cpf" label="CPF" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="phoneE164" label="Celular E.164" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="birthDate" label="Nascimento (AAAA-MM-DD)">
            <Input placeholder="2012-05-10" />
          </Form.Item>
          <Form.Item name="guardianName" label="Responsável (se menor)">
            <Input />
          </Form.Item>
          <Form.Item name="guardianPhoneE164" label="Celular do responsável">
            <Input />
          </Form.Item>
          <Form.Item name="whatsappOptIn" label="Consentimento WhatsApp" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Salvar aluno
          </Button>
        </Form>
      </Modal>
    </div>
  );
}
