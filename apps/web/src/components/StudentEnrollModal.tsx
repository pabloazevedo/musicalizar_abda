import { Alert, DatePicker, Form, Modal, Select, message } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { api } from '../api/client';

type Row = Record<string, unknown>;

type Props = {
  open: boolean;
  onClose: () => void;
  studentId: string;
  studentName: string;
  studyAuthorized: boolean;
  onDone?: () => void;
};

export function StudentEnrollModal({
  open,
  onClose,
  studentId,
  studentName,
  studyAuthorized,
  onDone,
}: Props) {
  const [groups, setGroups] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<{ classGroupId: string; enrolledAt: Dayjs }>();

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    form.setFieldsValue({ enrolledAt: dayjs(), classGroupId: undefined });
    void api
      .listClassGroups()
      .then(setGroups)
      .catch((e: Error) => message.error(e.message))
      .finally(() => setLoading(false));
  }, [open, form]);

  const submit = async () => {
    if (!studyAuthorized) {
      message.warning('Complete a autorização de estudo/LGPD na ficha antes de matricular.');
      return;
    }
    const values = await form.validateFields();
    setSaving(true);
    try {
      await api.enroll(
        values.classGroupId,
        studentId,
        values.enrolledAt.format('YYYY-MM-DD'),
      );
      message.success(`${studentName} matriculado(a)`);
      onClose();
      onDone?.();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao matricular');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`Matricular — ${studentName}`}
      open={open}
      onCancel={onClose}
      onOk={() => void submit()}
      okText="Confirmar matrícula"
      confirmLoading={saving}
      destroyOnClose
      okButtonProps={{ disabled: !studyAuthorized }}
    >
      {!studyAuthorized ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Autorização de estudo pendente"
          description="Atualize consentimentos LGPD e assinatura na ficha do aluno."
        />
      ) : null}
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item
          name="classGroupId"
          label="Turma"
          rules={[{ required: true, message: 'Escolha a turma' }]}
        >
          <Select
            loading={loading}
            showSearch
            optionFilterProp="label"
            placeholder="Selecione a turma"
            options={groups.map((g) => ({
              value: String(g.id),
              label: `${String(g.name)}${
                g.instrumentOrSubject ? ` · ${String(g.instrumentOrSubject)}` : ''
              }${
                typeof g.maxStudents === 'number'
                  ? ` (vagas até ${String(g.maxStudents)})`
                  : ''
              }`,
            }))}
          />
        </Form.Item>
        <Form.Item
          name="enrolledAt"
          label="Data de início"
          rules={[{ required: true, message: 'Informe a data' }]}
        >
          <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
