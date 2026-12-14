import { Button, Form, Input, Modal, Space, Switch, Table, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { api } from '../api/client';

type Row = Record<string, unknown>;

export function StudentsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);

  const reload = async () => {
    setRows(await api.listStudents());
  };

  useEffect(() => {
    void reload().catch((e: Error) => message.error(e.message));
  }, []);

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space style={{ width: '100%', justifyContent: 'space-between' }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Alunos
        </Typography.Title>
        <Button type="primary" onClick={() => setOpen(true)}>
          Novo aluno
        </Button>
      </Space>
      <Table
        rowKey={(r) => String(r.id)}
        dataSource={rows}
        columns={[
          { title: 'Nome', dataIndex: 'fullName' },
          { title: 'CPF', dataIndex: 'cpf' },
          { title: 'Telefone', dataIndex: 'phoneE164' },
          {
            title: 'WhatsApp',
            dataIndex: 'whatsappOptIn',
            render: (v: boolean) => (v ? 'Sim' : 'Não'),
          },
        ]}
      />
      <Modal title="Novo aluno" open={open} onCancel={() => setOpen(false)} footer={null} destroyOnClose>
        <Form
          layout="vertical"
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
          <Form.Item name="fullName" label="Nome" rules={[{ required: true }]}>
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
          <Form.Item name="guardianName" label="Responsável">
            <Input />
          </Form.Item>
          <Form.Item name="guardianPhoneE164" label="Celular responsável">
            <Input />
          </Form.Item>
          <Form.Item name="whatsappOptIn" label="WhatsApp opt-in" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Criar
          </Button>
        </Form>
      </Modal>
    </Space>
  );
}
