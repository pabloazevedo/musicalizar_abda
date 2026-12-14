import { Button, Form, Input, Select, Space, Table, Typography, message } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../api/client';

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
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Avisos WhatsApp
      </Typography.Title>
      <Form
        layout="vertical"
        style={{ maxWidth: 640 }}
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
            message.success(`Aviso criado · ${String(data.jobsCreated ?? 0)} jobs`);
            setJobs(await api.noticeJobs(String(data.id)));
          } catch (e) {
            message.error(e instanceof Error ? e.message : 'Erro');
          }
        }}
      >
        <Form.Item name="title" label="Título" rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name="body" label="Mensagem" rules={[{ required: true }]}>
          <Input.TextArea rows={4} />
        </Form.Item>
        <Form.Item name="segment" label="Segmento" rules={[{ required: true }]}>
          <Select
            options={[
              { value: 'CLASS_GROUP', label: 'Turma' },
              { value: 'MY_STUDENTS', label: 'Meus alunos' },
            ]}
          />
        </Form.Item>
        <Form.Item noStyle shouldUpdate={(p, c) => p.segment !== c.segment}>
          {({ getFieldValue }) =>
            getFieldValue('segment') === 'CLASS_GROUP' ? (
              <Form.Item name="classGroupId" label="Turma" rules={[{ required: true }]}>
                <Select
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
          Enviar
        </Button>
      </Form>
      {jobs.length > 0 && (
        <Table
          rowKey={(r) => String(r.id)}
          dataSource={jobs}
          pagination={false}
          columns={[
            { title: 'Telefone', dataIndex: 'toPhoneE164' },
            { title: 'Status', dataIndex: 'status' },
            { title: 'Tentativas', dataIndex: 'attempts' },
          ]}
        />
      )}
    </Space>
  );
}
