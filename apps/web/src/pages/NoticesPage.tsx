import { Button, Form, Input, Select, Table, Tag, message } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { PageHeader } from '../components/PageHeader';

type Row = Record<string, unknown>;

export function NoticesPage() {
  const [groups, setGroups] = useState<Row[]>([]);
  const [jobs, setJobs] = useState<Row[]>([]);

  useEffect(() => {
    void api
      .listClassGroups()
      .then(setGroups)
      .catch((e: Error) => message.error(e.message));
  }, []);

  return (
    <div>
      <PageHeader
        title="Avisos"
        subtitle="Dispare mensagens WhatsApp para uma turma ou para seus alunos."
      />

      <div className="abda-surface-panel" style={{ maxWidth: 640, marginBottom: 20 }}>
        <Form
          layout="vertical"
          requiredMark={false}
          initialValues={{ segment: 'CLASS_GROUP' }}
          onFinish={async (v: {
            title: string;
            body: string;
            segment: string;
            classGroupId?: string;
          }) => {
            try {
              const payload: Row = {
                title: v.title,
                body: v.body,
                segment: v.segment,
              };
              if (v.segment === 'CLASS_GROUP' && v.classGroupId) {
                payload.classGroupId = v.classGroupId;
              }
              const data = await api.createNotice(payload);
              message.success(`Aviso criado · ${String(data.jobsCreated ?? 0)} envios`);
              setJobs(await api.noticeJobs(String(data.id)));
            } catch (e) {
              message.error(e instanceof Error ? e.message : 'Erro');
            }
          }}
        >
          <Form.Item name="title" label="Título" rules={[{ required: true }]}>
            <Input placeholder="Assunto curto" />
          </Form.Item>
          <Form.Item name="body" label="Mensagem" rules={[{ required: true }]}>
            <Input.TextArea rows={4} placeholder="Texto enviado no WhatsApp" />
          </Form.Item>
          <Form.Item name="segment" label="Destino" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'CLASS_GROUP', label: 'Turma específica' },
                { value: 'MY_STUDENTS', label: 'Meus alunos' },
              ]}
            />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(p, c) => p.segment !== c.segment}>
            {({ getFieldValue }) =>
              getFieldValue('segment') === 'CLASS_GROUP' ? (
                <Form.Item name="classGroupId" label="Turma" rules={[{ required: true }]}>
                  <Select
                    placeholder="Escolha a turma"
                    options={groups.map((g) => ({
                      value: String(g.id),
                      label: String(g.name),
                    }))}
                  />
                </Form.Item>
              ) : null
            }
          </Form.Item>
          <Button type="primary" htmlType="submit">
            Enviar aviso
          </Button>
        </Form>
      </div>

      {jobs.length > 0 && (
        <div className="abda-surface-panel">
          <div className="abda-display" style={{ fontWeight: 700, marginBottom: 12 }}>
            Filas de envio
          </div>
          <Table
            rowKey={(r) => String(r.id)}
            dataSource={jobs}
            pagination={false}
            columns={[
              { title: 'Telefone', dataIndex: 'toPhoneE164' },
              {
                title: 'Status',
                dataIndex: 'status',
                render: (s: string) => {
                  const color =
                    s === 'SENT'
                      ? 'success'
                      : s === 'FAILED'
                        ? 'error'
                        : s === 'SKIPPED'
                          ? 'default'
                          : 'processing';
                  return <Tag color={color}>{s}</Tag>;
                },
              },
              { title: 'Tentativas', dataIndex: 'attempts' },
            ]}
          />
        </div>
      )}
    </div>
  );
}
