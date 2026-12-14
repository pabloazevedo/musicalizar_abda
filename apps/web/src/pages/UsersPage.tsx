import {
  Button,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  message,
} from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { PageHeader } from '../components/PageHeader';

type Row = Record<string, unknown>;

export function UsersPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [roleUser, setRoleUser] = useState<Row | null>(null);
  const [attachUser, setAttachUser] = useState<Row | null>(null);
  const [alsoTeacher, setAlsoTeacher] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    setLoading(true);
    try {
      setRows(await api.listUsers());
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
        title="Usuários"
        subtitle="Papel e perfil docente são independentes."
        extra={
          <Button type="primary" onClick={() => setCreateOpen(true)}>
            Novo staff
          </Button>
        }
      />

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
              render: (v: string) => <Tag color="geekblue">{v}</Tag>,
            },
            {
              title: 'Docente',
              dataIndex: 'isTeacher',
              render: (v: boolean) =>
                v ? <Tag color="success">Sim</Tag> : <span style={{ color: '#9aa6b8' }}>—</span>,
            },
            {
              title: 'Ações',
              render: (_, r) => (
                <Space>
                  <Button size="small" onClick={() => setRoleUser(r)}>
                    Papel
                  </Button>
                  {!r.isTeacher && (
                    <Button size="small" onClick={() => setAttachUser(r)}>
                      Vincular professor
                    </Button>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </div>

      <Modal
        title="Novo staff"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form
          layout="vertical"
          requiredMark={false}
          initialValues={{ role: 'COORDINATOR', phoneE164: '+55' }}
          onFinish={async (v) => {
            try {
              const payload: Row = {
                displayName: v.displayName,
                email: v.email,
                password: v.password,
                role: v.role,
              };
              if (alsoTeacher) {
                payload.alsoTeacher = true;
                payload.cpf = v.cpf;
                payload.phoneE164 = v.phoneE164;
              }
              await api.createStaffUser(payload);
              message.success('Usuário criado');
              setCreateOpen(false);
              setAlsoTeacher(false);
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
          <Form.Item name="role" label="Papel" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'COORDINATOR', label: 'Coordenador' },
                { value: 'SYSTEM_ANALYST', label: 'Analista de Sistemas' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Também é professor">
            <Switch checked={alsoTeacher} onChange={setAlsoTeacher} />
          </Form.Item>
          {alsoTeacher && (
            <>
              <Form.Item name="cpf" label="CPF" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
              <Form.Item name="phoneE164" label="Celular" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </>
          )}
          <Button type="primary" htmlType="submit" block>
            Criar
          </Button>
        </Form>
      </Modal>

      <Modal
        title="Alterar papel"
        open={!!roleUser}
        onCancel={() => setRoleUser(null)}
        footer={null}
        destroyOnClose
      >
        <Form
          layout="vertical"
          requiredMark={false}
          initialValues={{ role: roleUser?.role }}
          onFinish={async (v: { role: string }) => {
            try {
              await api.updateUser(String(roleUser!.id), { role: v.role });
              message.success('Papel atualizado');
              setRoleUser(null);
              await reload();
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          <Form.Item name="role" label="Papel" rules={[{ required: true }]}>
            <Select
              options={[
                ...(roleUser?.isTeacher
                  ? [{ value: 'TEACHER', label: 'Professor' }]
                  : []),
                { value: 'COORDINATOR', label: 'Coordenador' },
                { value: 'SYSTEM_ANALYST', label: 'Analista de Sistemas' },
              ]}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Salvar
          </Button>
        </Form>
      </Modal>

      <Modal
        title="Vincular perfil de professor"
        open={!!attachUser}
        onCancel={() => setAttachUser(null)}
        footer={null}
        destroyOnClose
      >
        <Form
          layout="vertical"
          requiredMark={false}
          initialValues={{ phoneE164: '+55' }}
          onFinish={async (v: { cpf: string; phoneE164: string }) => {
            try {
              await api.attachTeacher({
                userId: attachUser!.id,
                cpf: v.cpf,
                phoneE164: v.phoneE164,
              });
              message.success('Perfil vinculado');
              setAttachUser(null);
              await reload();
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          <Form.Item name="cpf" label="CPF" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="phoneE164" label="Celular" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Vincular
          </Button>
        </Form>
      </Modal>
    </div>
  );
}
