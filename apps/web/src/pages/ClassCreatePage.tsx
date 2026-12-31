import { ArrowLeftOutlined, ReadOutlined } from '@ant-design/icons';
import { Button, Col, Form, Input, InputNumber, Row, Select, Space, Typography, message } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { ABDA } from '../theme/abdaTheme';

type Row = Record<string, unknown>;

export function ClassCreatePage() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [teachers, setTeachers] = useState<Row[]>([]);

  useEffect(() => {
    if (!api.isStaff) return;
    void api.listTeachers().then(setTeachers).catch(() => undefined);
  }, []);

  return (
    <div className="abda-class-create">
      <div className="abda-student-create__toolbar">
        <div className="abda-student-create__toolbar-copy">
          <Typography.Text strong style={{ color: ABDA.primary, fontSize: 15 }}>
            Nova turma
          </Typography.Text>
          <p>Defina nome, horário e, se for o caso, o professor responsável.</p>
        </div>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/turmas')}>
          Voltar às turmas
        </Button>
      </div>

      <div className="abda-student-create__intro">
        <div className="abda-student-create__intro-icon" aria-hidden>
          <ReadOutlined />
        </div>
        <div>
          <Typography.Text strong style={{ color: ABDA.primary, display: 'block' }}>
            Cadastro da turma
          </Typography.Text>
          <Typography.Text type="secondary">
            Depois de criar, você matricula alunos, registra chamada e avaliações na lista de turmas.
          </Typography.Text>
        </div>
      </div>

      <Form
        layout="vertical"
        requiredMark="optional"
        className="abda-surface-panel"
        style={{ maxWidth: 640, padding: '24px 24px 8px' }}
        initialValues={{ durationMinutes: 60 }}
        onFinish={async (v: {
          name: string;
          instrumentOrSubject?: string;
          teacherId?: string;
          durationMinutes?: number;
          maxStudents?: number | null;
          startsAtLocal?: string;
        }) => {
          setSaving(true);
          try {
            const payload: Row = {
              name: v.name.trim(),
              instrumentOrSubject: v.instrumentOrSubject?.trim() || null,
              durationMinutes: v.durationMinutes ?? 60,
              startsAtLocal: v.startsAtLocal?.trim() || null,
              maxStudents: v.maxStudents ?? null,
            };
            if (v.teacherId) payload.teacherId = v.teacherId;
            const created = await api.createClassGroup(payload);
            message.success('Turma criada');
            navigate('/turmas', { replace: true, state: { selectedClassId: String(created.id) } });
          } catch (e) {
            message.error(e instanceof Error ? e.message : 'Erro ao criar turma');
          } finally {
            setSaving(false);
          }
        }}
      >
        <Row gutter={[16, 0]}>
          <Col xs={24}>
            <Form.Item
              name="name"
              label="Nome da turma"
              rules={[{ required: true, message: 'Informe o nome da turma' }]}
            >
              <Input size="large" placeholder="Ex.: Violão iniciante" maxLength={120} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="instrumentOrSubject" label="Instrumento / matéria">
              <Input size="large" placeholder="Ex.: Violão" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="startsAtLocal" label="Horário de início">
              <Input size="large" placeholder="Ex.: 14:00" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="durationMinutes"
              label="Duração (minutos)"
              rules={[{ required: true, message: 'Informe a duração' }]}
            >
              <InputNumber size="large" min={15} max={480} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="maxStudents"
              label="Vagas (máx. alunos ativos)"
              extra="Opcional. Avisa ao matricular além do limite."
            >
              <InputNumber size="large" min={1} max={500} style={{ width: '100%' }} placeholder="Ex.: 15" />
            </Form.Item>
          </Col>
          {api.isStaff ? (
            <Col xs={24} sm={12}>
              <Form.Item name="teacherId" label="Professor responsável">
                <Select
                  size="large"
                  allowClear
                  placeholder="Selecione"
                  options={teachers.filter((t) => t.isActive !== false).map((t) => ({
                    value: String(t.id),
                    label: `${String(t.displayName)} (${String(t.roleLabel)})`,
                  }))}
                />
              </Form.Item>
            </Col>
          ) : null}
        </Row>

        <div className="abda-form-footer" style={{ marginTop: 8, position: 'static', boxShadow: 'none' }}>
          <Typography.Text type="secondary" className="abda-form-footer__hint">
            A matrícula de alunos é feita depois, na tela da turma.
          </Typography.Text>
          <Space wrap>
            <Button size="large" onClick={() => navigate('/turmas')} disabled={saving}>
              Cancelar
            </Button>
            <Button type="primary" htmlType="submit" size="large" loading={saving}>
              Criar turma
            </Button>
          </Space>
        </div>
      </Form>
    </div>
  );
}
