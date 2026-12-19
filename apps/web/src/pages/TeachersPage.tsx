import { UserOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Select, Table, Tag, message } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

type Row = Record<string, unknown>;

export function TeachersPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    setLoading(true);
    try {
      setRows(await api.listTeachers());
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
        title="Professores"
        subtitle="Perfis docentes — o papel RBAC pode ser professor, coordenador ou analista."
        extra={
          <Button type="primary" onClick={() => setOpen(true)}>
            Novo professor
          </Button>
        }
      />

      {!loading && rows.length === 0 ? (
        <EmptyState
          icon={<UserOutlined />}
          title="Nenhum professor"
          description="Cadastre quem pode ser dono de turma."
          actionLabel="Novo professor"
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
                dataIndex: 'displayName',
                render: (v: string) => <strong>{v}</strong>,
              },
              { title: 'E-mail', dataIndex: 'email' },
              {
                title: 'Papel',
                dataIndex: 'roleLabel',
                render: (v: string) => <Tag color="blue">{v}</Tag>,
              },
              {
                title: 'Status',
                dataIndex: 'isActive',
                render: (v: boolean) =>
                  v ? <Tag color="success">Ativo</Tag> : <Tag>Inativo</Tag>,
              },
            ]}
          />
        </div>
      )}

      <Modal
        title="Novo professor"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnClose
        width={520}
      >
        <Form
          layout="vertical"
          requiredMark={false}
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
          <Form.Item name="password" label="Senha inicial" rules={[{ required: true, min: 8 }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name="cpf" label="CPF" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="phoneE164" label="Celular" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="role" label="Papel no sistema" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'TEACHER', label: 'Professor' },
                { value: 'COORDINATOR', label: 'Coordenador (também professor)' },
                ...(api.isSystemAnalyst
                  ? [{ value: 'SYSTEM_ANALYST', label: 'Analista (também professor)' }]
                  : []),
              ]}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Criar
          </Button>
        </Form>
      </Modal>
    </div>
  );
}
