import { Button, Form, Input, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../api/client';

type Row = Record<string, unknown>;

export function TeachersPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);

  const reload = async () => setRows(await api.listTeachers());

  useEffect(() => {
    void reload().catch((e: Error) => message.error(e.message));
  }, []);

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space style={{ width: '100%', justifyContent: 'space-between' }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Professores
        </Typography.Title>
        <Button type="primary" onClick={() => setOpen(true)}>
          Novo professor
        </Button>
      </Space>
      <Table
        rowKey={(r) => String(r.id)}
        dataSource={rows}
        columns={[
          { title: 'Nome', dataIndex: 'displayName' },
          { title: 'E-mail', dataIndex: 'email' },
          {
            title: 'Papel',
            dataIndex: 'roleLabel',
            render: (v: string) => <Tag color="blue">{v}</Tag>,
          },
          {
            title: 'Status',
            dataIndex: 'isActive',
            render: (v: boolean) => (v ? <Tag color="green">Ativo</Tag> : <Tag>Inativo</Tag>),
          },
        ]}
      />
      <Modal
        title="Novo professor"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form
          layout="vertical"
          initialValues={{ phoneE164: '+55', role: 'TEACHER' }}
          onFinish={async (v) => {
            try {
              await api.createTeacher(v);
              message.success('Professor criado');
              setOpen(false);
              await reload();
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          <Form.Item name="displayName" label="Nome" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="email" label="E-mail" rules={[{ required: true, type: 'email' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="password" label="Senha" rules={[{ required: true, min: 8 }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name="cpf" label="CPF" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="phoneE164" label="Celular" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="role" label="Papel" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'TEACHER', label: 'Professor' },
                { value: 'COORDINATOR', label: 'Coordenador (também professor)' },
                { value: 'SYSTEM_ANALYST', label: 'Analista (também professor)' },
              ]}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Criar
          </Button>
        </Form>
      </Modal>
    </Space>
  );
}
