import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  EyeInvisibleOutlined,
  EyeOutlined,
  FileProtectOutlined,
  InboxOutlined,
  LockOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Col,
  DatePicker,
  Form,
  Input,
  Row,
  Select,
  Space,
  Steps,
  Switch,
  Typography,
  Upload,
  message,
} from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { StudentAssessmentsBlock } from '../components/StudentAssessmentsBlock';
import { StudentEnrollModal } from '../components/StudentEnrollModal';
import { ABDA } from '../theme/abdaTheme';

type ExistingDoc = {
  id: string;
  kind: string;
  kindLabel?: string;
  originalFilename: string;
  downloadPath?: string;
};

const SHIFT_OPTIONS = [
  { value: 'MORNING', label: 'Manhã' },
  { value: 'AFTERNOON', label: 'Tarde' },
  { value: 'EVENING', label: 'Noite' },
  { value: 'FULL_DAY', label: 'Integral' },
];

const RELATIONSHIP_OPTIONS = [
  { value: 'Mãe', label: 'Mãe' },
  { value: 'Pai', label: 'Pai' },
  { value: 'Tutor(a)', label: 'Tutor(a)' },
  { value: 'Avó/Avô', label: 'Avó / Avô' },
  { value: 'Outro', label: 'Outro vínculo' },
];

const SECTIONS = [
  { key: 'aluno', title: 'Aluno' },
  { key: 'responsavel', title: 'Responsável' },
  { key: 'contato', title: 'Contato' },
  { key: 'curso', title: 'Curso' },
  { key: 'documentos', title: 'Documentos' },
  { key: 'consentimento', title: 'Consentimento' },
] as const;

function ageFromBirth(birth: Dayjs | null): number | null {
  if (!birth || !birth.isValid()) return null;
  return dayjs().diff(birth, 'year');
}

function fileFromList(list: UploadFile[]): File | null {
  const raw = list[0]?.originFileObj;
  return raw instanceof File ? raw : null;
}

function SectionTitle({
  step,
  title,
  hint,
}: {
  step: number;
  title: string;
  hint?: string;
}) {
  return (
    <div className="abda-form-section__head">
      <span className="abda-form-section__step" aria-hidden>
        {step}
      </span>
      <div>
        <Typography.Title level={4} className="abda-form-section__title">
          {title}
        </Typography.Title>
        {hint ? (
          <Typography.Text type="secondary" className="abda-form-section__hint">
            {hint}
          </Typography.Text>
        ) : null}
      </div>
    </div>
  );
}

export function StudentCreatePage() {
  const navigate = useNavigate();
  const { studentId } = useParams<{ studentId?: string }>();
  const isEdit = Boolean(studentId);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [loadingStudent, setLoadingStudent] = useState(isEdit);
  const [activeStep, setActiveStep] = useState(0);
  const [fichaFiles, setFichaFiles] = useState<UploadFile[]>([]);
  const [prontuarioFiles, setProntuarioFiles] = useState<UploadFile[]>([]);
  const [existingDocs, setExistingDocs] = useState<ExistingDoc[]>([]);
  const [editInitialValues, setEditInitialValues] = useState<Record<string, unknown> | null>(
    null,
  );
  const [studyAuthorized, setStudyAuthorized] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  /** Em edição, CPF/RG/telefones/endereço ficam ocultos até revelar (LGPD / shoulder surfing). */
  const [showSensitive, setShowSensitive] = useState(!isEdit);
  const skipAutoSignerRef = useRef(isEdit);

  const birthDate = Form.useWatch('birthDate', form) as Dayjs | null | undefined;
  const fullName = Form.useWatch('fullName', form) as string | undefined;
  const guardianName = Form.useWatch('guardianName', form) as string | undefined;

  const age = useMemo(() => ageFromBirth(birthDate ?? null), [birthDate]);
  const isMinor = age !== null && age < 18;
  const docsReady = fichaFiles.length > 0 && prontuarioFiles.length > 0;
  const hasExistingFicha = existingDocs.some((d) => d.kind === 'REGISTRATION_FORM');
  const hasExistingProntuario = existingDocs.some((d) => d.kind === 'SOCIAL_RECORD');

  useEffect(() => {
    if (!studentId) {
      setLoadingStudent(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      setLoadingStudent(true);
      try {
        const s = await api.getStudent(studentId);
        if (cancelled) return;
        skipAutoSignerRef.current = true;
        setStudyAuthorized(Boolean(s.studyAuthorized));
        setEditInitialValues({
          fullName: s.fullName,
          birthDate: s.birthDate ? dayjs(String(s.birthDate)) : null,
          cpf: s.cpf,
          rg: s.rg ?? undefined,
          email: s.email ?? undefined,
          phoneE164: s.phoneE164,
          altPhoneE164: s.altPhoneE164 ?? undefined,
          cep: s.cep ?? undefined,
          addressStreet: s.addressStreet ?? undefined,
          addressNumber: s.addressNumber ?? undefined,
          addressComplement: s.addressComplement ?? undefined,
          addressNeighborhood: s.addressNeighborhood ?? undefined,
          addressCity: s.addressCity ?? undefined,
          addressUf: s.addressUf ?? undefined,
          guardianName: s.guardianName ?? undefined,
          guardianRelationship: s.guardianRelationship ?? undefined,
          guardianRg: s.guardianRg ?? undefined,
          guardianCpf: s.guardianCpf ?? undefined,
          guardianPhoneE164: s.guardianPhoneE164 ?? undefined,
          courseOrWorkshop: s.courseOrWorkshop ?? undefined,
          schoolShift: s.schoolShift ?? undefined,
          schedulePreference: s.schedulePreference ?? undefined,
          classLocation: s.classLocation ?? undefined,
          whatsappOptIn: Boolean(s.whatsappOptIn),
          lgpdConsent: Boolean(s.lgpdConsent),
          enrollmentConsent: Boolean(s.enrollmentConsent),
          consentSignerRole: s.consentSignerRole ?? undefined,
          consentSignedPlace: s.consentSignedPlace ?? 'Instituto Abda',
          signerFullName: s.signerFullName ?? undefined,
          instituteRepresentativeName: s.instituteRepresentativeName ?? undefined,
          notes: s.notes ?? undefined,
        });
        const docs = Array.isArray(s.documents)
          ? (s.documents as ExistingDoc[]).map((d) => ({
              id: String(d.id),
              kind: String(d.kind),
              kindLabel: d.kindLabel ? String(d.kindLabel) : undefined,
              originalFilename: String(d.originalFilename),
              downloadPath: d.downloadPath ? String(d.downloadPath) : undefined,
            }))
          : [];
        setExistingDocs(docs);
      } catch (e) {
        message.error(e instanceof Error ? e.message : 'Erro ao carregar aluno');
        navigate('/alunos');
      } finally {
        if (!cancelled) setLoadingStudent(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId, navigate]);

  useEffect(() => {
    if (skipAutoSignerRef.current) {
      skipAutoSignerRef.current = false;
      return;
    }
    if (isMinor) {
      form.setFieldsValue({ consentSignerRole: 'LEGAL_GUARDIAN' });
      if (guardianName?.trim()) {
        form.setFieldsValue({ signerFullName: guardianName.trim() });
      }
    } else if (age !== null) {
      form.setFieldsValue({ consentSignerRole: 'SELF' });
      if (fullName?.trim()) {
        form.setFieldsValue({ signerFullName: fullName.trim() });
      }
    }
  }, [isMinor, age, form, guardianName, fullName]);

  const scrollToSection = (index: number) => {
    setActiveStep(index);
    const id = `sec-${SECTIONS[index].key}`;
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (loadingStudent || (isEdit && !editInitialValues)) {
    return (
      <div className="abda-student-create">
        <Typography.Text type="secondary">Carregando ficha do aluno…</Typography.Text>
      </div>
    );
  }

  const formInitialValues = editInitialValues ?? {
    phoneE164: '+55',
    whatsappOptIn: true,
    lgpdConsent: false,
    enrollmentConsent: false,
    consentSignedPlace: 'Instituto Abda',
    birthDate: dayjs().subtract(12, 'year'),
    classLocation: 'Sede Instituto Abda',
  };

  return (
    <div className="abda-student-create">
      <div className="abda-student-create__toolbar">
        <div className="abda-student-create__toolbar-copy">
          <Typography.Text strong style={{ color: ABDA.primary, fontSize: 15 }}>
            {isEdit ? 'Editar cadastro do aluno' : 'Cadastro completo do aluno'}
          </Typography.Text>
          <p>
            {isEdit
              ? 'Atualize os dados, substitua documentos se necessário e confirme os consentimentos.'
              : 'Preencha os dados, anexe os documentos assinados e confirme a autorização.'}
          </p>
        </div>
        <Space wrap>
          {isEdit ? (
            <Button
              icon={showSensitive ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              onClick={() => setShowSensitive((v) => !v)}
            >
              {showSensitive ? 'Ocultar dados sensíveis' : 'Revelar dados sensíveis'}
            </Button>
          ) : null}
          {isEdit ? (
            <Button icon={<ReadOutlined />} type="primary" ghost onClick={() => setEnrollOpen(true)}>
              Matricular em turma
            </Button>
          ) : null}
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/alunos')}>
            Voltar à lista
          </Button>
        </Space>
      </div>

      {isEdit && !showSensitive ? (
        <Alert
          type="warning"
          showIcon
          icon={<LockOutlined />}
          className="abda-form-alert"
          style={{ marginBottom: 16 }}
          message="CPF, RG, telefones e endereço estão ocultos"
          description="Dados pessoais sensíveis não aparecem na tela por padrão. Use “Revelar dados sensíveis” só se precisar conferir ou alterar."
        />
      ) : null}

      <div className="abda-student-create__intro">
        <div className="abda-student-create__intro-icon" aria-hidden>
          <SafetyCertificateOutlined />
        </div>
        <div>
          <Typography.Text strong style={{ color: ABDA.primary, display: 'block' }}>
            Autorização para estudar
          </Typography.Text>
          <Typography.Text type="secondary">
            Menores de 18 anos precisam da assinatura de pais, tutores ou representante legal.
            Maiores assinam em próprio nome. Consentimento LGPD é obrigatório.
          </Typography.Text>
        </div>
      </div>

      <div className="abda-student-create__steps abda-surface-panel">
        <Steps
          size="small"
          current={activeStep}
          onChange={scrollToSection}
          items={SECTIONS.map((s) => ({ title: s.title }))}
          responsive
        />
      </div>

      <Form
        key={isEdit ? `edit-${studentId}` : 'create'}
        form={form}
        layout="vertical"
        requiredMark="optional"
        className="abda-student-create__form"
        scrollToFirstError={{ behavior: 'smooth', block: 'center' }}
        initialValues={formInitialValues}
        onFinishFailed={() => {
          message.warning('Revise os campos destacados antes de salvar.');
        }}
        onFinish={async (v) => {
          setSaving(true);
          try {
            const birth = v.birthDate as Dayjs;
            const birthIso = birth.format('YYYY-MM-DD');
            const computedAge = ageFromBirth(birth);
            const signerRole =
              computedAge !== null && computedAge < 18
                ? 'LEGAL_GUARDIAN'
                : v.consentSignerRole || 'SELF';
            const payload = {
              ...v,
              birthDate: birthIso,
              email: v.email || null,
              rg: v.rg || null,
              altPhoneE164: v.altPhoneE164 || null,
              guardianName: v.guardianName || null,
              guardianRelationship: v.guardianRelationship || null,
              guardianRg: v.guardianRg || null,
              guardianCpf: v.guardianCpf || null,
              guardianPhoneE164: v.guardianPhoneE164 || null,
              courseOrWorkshop: v.courseOrWorkshop || null,
              schoolShift: v.schoolShift || null,
              schedulePreference: v.schedulePreference || null,
              classLocation: v.classLocation || null,
              consentSignerRole: signerRole,
              signerFullName:
                v.signerFullName ||
                (signerRole === 'LEGAL_GUARDIAN' ? v.guardianName : v.fullName),
              instituteRepresentativeName: v.instituteRepresentativeName || null,
              cep: v.cep || null,
              addressStreet: v.addressStreet || null,
              addressNumber: v.addressNumber || null,
              addressComplement: v.addressComplement || null,
              addressNeighborhood: v.addressNeighborhood || null,
              addressCity: v.addressCity || null,
              addressUf: v.addressUf ? String(v.addressUf).toUpperCase() : null,
              notes: v.notes || null,
            };
            const saved = isEdit
              ? await api.updateStudent(studentId!, payload)
              : await api.createStudent(payload);
            const id = String(saved.id);
            const ficha = fileFromList(fichaFiles);
            const prontuario = fileFromList(prontuarioFiles);
            if (ficha) {
              await api.uploadStudentDocument(id, 'REGISTRATION_FORM', ficha);
            }
            if (prontuario) {
              await api.uploadStudentDocument(id, 'SOCIAL_RECORD', prontuario);
            }
            message.success(
              isEdit
                ? ficha || prontuario
                  ? 'Aluno atualizado e documentos salvos'
                  : 'Aluno atualizado'
                : ficha || prontuario
                  ? 'Aluno cadastrado e documentos assinados salvos'
                  : 'Aluno cadastrado com autorização de estudo',
            );
            const qs = new URLSearchParams({
              highlight: id,
              q: String(v.fullName ?? '').trim(),
            });
            navigate(`/alunos?${qs}`);
          } catch (e) {
            message.error(e instanceof Error ? e.message : 'Erro');
          } finally {
            setSaving(false);
          }
        }}
      >
        <section id="sec-aluno" className="abda-form-section abda-surface-panel">
          <SectionTitle
            step={1}
            title="Dados do aluno(a)"
            hint="Identificação básica usada na matrícula e nas comunicações."
          />
          <Row gutter={[20, 0]}>
            <Col xs={24}>
              <Form.Item
                name="fullName"
                label="Nome completo"
                rules={[{ required: true, message: 'Informe o nome completo' }]}
              >
                <Input size="large" placeholder="Nome como no documento" prefix={<UserOutlined />} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="birthDate"
                label="Data de nascimento"
                rules={[{ required: true, message: 'Informe a data de nascimento' }]}
              >
                <DatePicker
                  size="large"
                  style={{ width: '100%' }}
                  format="DD/MM/YYYY"
                  placeholder="DD/MM/AAAA"
                  disabledDate={(d) => d.isAfter(dayjs(), 'day')}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item label="Idade">
                <div
                  className={`abda-age-badge${isMinor ? ' abda-age-badge--minor' : ''}${
                    age !== null && !isMinor ? ' abda-age-badge--adult' : ''
                  }`}
                >
                  {age === null ? '—' : `${age} anos`}
                  {age !== null ? (
                    <span className="abda-age-badge__tag">
                      {isMinor ? 'Menor' : 'Maior'}
                    </span>
                  ) : null}
                </div>
              </Form.Item>
            </Col>
            {showSensitive ? (
              <>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="cpf"
                    label="CPF"
                    rules={[{ required: true, message: 'Informe o CPF' }]}
                  >
                    {isEdit ? (
                      <Input.Password
                        size="large"
                        placeholder="000.000.000-00"
                        inputMode="numeric"
                        visibilityToggle
                        autoComplete="off"
                      />
                    ) : (
                      <Input size="large" placeholder="000.000.000-00" inputMode="numeric" autoComplete="off" />
                    )}
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="rg" label="RG" extra="Opcional">
                    {isEdit ? (
                      <Input.Password
                        size="large"
                        placeholder="Documento de identidade"
                        visibilityToggle
                        autoComplete="off"
                      />
                    ) : (
                      <Input size="large" placeholder="Documento de identidade" autoComplete="off" />
                    )}
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="email" label="E-mail" extra="Opcional">
                    <Input size="large" type="email" placeholder="aluno@email.com" autoComplete="off" />
                  </Form.Item>
                </Col>
              </>
            ) : (
              <Col span={24}>
                <Typography.Text type="secondary">
                  CPF, RG e e-mail ocultos nesta visualização.
                </Typography.Text>
              </Col>
            )}
          </Row>
          {isMinor ? (
            <Alert
              type="info"
              showIcon
              className="abda-form-alert"
              message="Aluno menor de 18 anos"
              description="A próxima seção (responsável) e a assinatura do consentimento são obrigatórias."
            />
          ) : null}
        </section>

        <section id="sec-responsavel" className="abda-form-section abda-surface-panel">
          <SectionTitle
            step={2}
            title="Contratante / responsável"
            hint={
              isMinor
                ? 'Obrigatório para menor de idade — pais, tutores ou representante legal.'
                : 'Preencha se outra pessoa for a contratante; caso contrário, pode deixar em branco.'
            }
          />
          <Row gutter={[20, 0]}>
            <Col xs={24} md={16}>
              <Form.Item
                name="guardianName"
                label="Nome completo do contratante"
                rules={
                  isMinor
                    ? [{ required: true, message: 'Obrigatório para menor de 18 anos' }]
                    : []
                }
              >
                <Input size="large" placeholder="Nome do responsável" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="guardianRelationship"
                label="Parentesco / vínculo"
                rules={isMinor ? [{ required: true, message: 'Informe o vínculo' }] : []}
              >
                <Select
                  size="large"
                  allowClear
                  options={RELATIONSHIP_OPTIONS}
                  placeholder="Selecione"
                />
              </Form.Item>
            </Col>
            {showSensitive ? (
              <>
                <Col xs={24} sm={8}>
                  <Form.Item name="guardianRg" label="RG">
                    {isEdit ? (
                      <Input.Password size="large" placeholder="Opcional" visibilityToggle autoComplete="off" />
                    ) : (
                      <Input size="large" placeholder="Opcional" autoComplete="off" />
                    )}
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="guardianCpf"
                    label="CPF"
                    rules={isMinor ? [{ required: true, message: 'CPF do responsável' }] : []}
                  >
                    {isEdit ? (
                      <Input.Password
                        size="large"
                        placeholder="000.000.000-00"
                        inputMode="numeric"
                        visibilityToggle
                        autoComplete="off"
                      />
                    ) : (
                      <Input size="large" placeholder="000.000.000-00" inputMode="numeric" autoComplete="off" />
                    )}
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="guardianPhoneE164"
                    label="Telefone"
                    rules={isMinor ? [{ required: true, message: 'Telefone do responsável' }] : []}
                  >
                    {isEdit ? (
                      <Input.Password
                        size="large"
                        placeholder="+55119…"
                        inputMode="tel"
                        visibilityToggle
                        autoComplete="off"
                      />
                    ) : (
                      <Input size="large" placeholder="+55119…" inputMode="tel" autoComplete="off" />
                    )}
                  </Form.Item>
                </Col>
              </>
            ) : (
              <Col span={24}>
                <Typography.Text type="secondary">
                  CPF, RG e telefone do responsável ocultos nesta visualização.
                </Typography.Text>
              </Col>
            )}
          </Row>
        </section>

        <section id="sec-contato" className="abda-form-section abda-surface-panel">
          <SectionTitle
            step={3}
            title="Endereço e contato"
            hint="Usado para comunicação e localização do aluno."
          />
          {showSensitive ? (
          <Row gutter={[20, 0]}>
            <Col xs={24} md={14}>
              <Form.Item name="addressStreet" label="Logradouro">
                <Input size="large" placeholder="Rua, avenida…" autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={12} md={4}>
              <Form.Item name="addressNumber" label="Número">
                <Input size="large" autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item name="cep" label="CEP">
                <Input size="large" placeholder="00000-000" inputMode="numeric" autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="addressComplement" label="Complemento">
                <Input size="large" placeholder="Apto, bloco…" autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="addressNeighborhood" label="Bairro">
                <Input size="large" autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="addressCity" label="Cidade">
                <Input size="large" autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={12} md={4}>
              <Form.Item name="addressUf" label="UF">
                <Input size="large" maxLength={2} placeholder="SP" style={{ textTransform: 'uppercase' }} autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item
                name="phoneE164"
                label="Telefone / WhatsApp"
                rules={[{ required: true, message: 'Informe o celular com DDI +55' }]}
              >
                {isEdit ? (
                  <Input.Password
                    size="large"
                    placeholder="+5511999999999"
                    inputMode="tel"
                    visibilityToggle
                    autoComplete="off"
                  />
                ) : (
                  <Input size="large" placeholder="+5511999999999" inputMode="tel" autoComplete="off" />
                )}
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item name="altPhoneE164" label="Contato alternativo">
                {isEdit ? (
                  <Input.Password
                    size="large"
                    placeholder="+5511…"
                    inputMode="tel"
                    visibilityToggle
                    autoComplete="off"
                  />
                ) : (
                  <Input size="large" placeholder="+5511…" inputMode="tel" autoComplete="off" />
                )}
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item label="WhatsApp">
                <div className="abda-switch-row">
                  <Form.Item name="whatsappOptIn" valuePropName="checked" noStyle>
                    <Switch />
                  </Form.Item>
                  <span>Opt-in para mensagens</span>
                </div>
              </Form.Item>
            </Col>
          </Row>
          ) : (
            <Typography.Text type="secondary">
              Endereço e telefones ocultos nesta visualização. O opt-in de WhatsApp permanece nos
              dados salvos.
            </Typography.Text>
          )}
        </section>

        <section id="sec-curso" className="abda-form-section abda-surface-panel">
          <SectionTitle
            step={4}
            title="Curso e logística"
            hint="Preferências da inscrição — a matrícula na turma é feita depois, em Turmas."
          />
          <Row gutter={[16, 0]}>
            <Col xs={24} md={12}>
              <Form.Item name="courseOrWorkshop" label="Curso / oficina">
                <Input size="large" placeholder="Violão, teclado, canto…" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="schoolShift" label="Turno escolar">
                <Select size="large" allowClear options={SHIFT_OPTIONS} placeholder="Selecione" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="schedulePreference" label="Dia / horário / período">
                <Input size="large" placeholder="Ex.: Terça e quinta, 14h" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="classLocation" label="Local">
                <Input size="large" placeholder="Sede Instituto Abda" />
              </Form.Item>
            </Col>
          </Row>
        </section>

        <section id="sec-documentos" className="abda-form-section abda-surface-panel">
          <SectionTitle
            step={5}
            title="Documentos assinados"
            hint={
              isEdit
                ? 'Substitua a ficha ou o prontuário enviando um novo arquivo. PDF ou imagem, até 12 MB.'
                : 'Anexe a ficha e o prontuário assinados pelo aluno ou responsável. PDF ou imagem, até 12 MB.'
            }
          />
          <div className="abda-doc-templates">
            <Button
              href="/templates/ficha-cadastro-instituto-abda.pdf"
              target="_blank"
              rel="noreferrer"
              icon={<FileProtectOutlined />}
            >
              Modelo — Ficha de Cadastro
            </Button>
            <Button
              href="/templates/prontuario-identificacao-acompanhamento-social.pdf"
              target="_blank"
              rel="noreferrer"
              icon={<FileProtectOutlined />}
            >
              Modelo — Prontuário social
            </Button>
          </div>
          {isEdit && existingDocs.length > 0 ? (
            <Space direction="vertical" style={{ width: '100%', marginBottom: 16 }} size="small">
              {existingDocs.map((doc) => (
                <Typography.Text key={doc.id}>
                  {doc.kindLabel ?? doc.kind}:{' '}
                  <a
                    href={api.studentDocumentDownloadUrl(studentId!, doc.id)}
                    onClick={async (e) => {
                      e.preventDefault();
                      try {
                        const res = await fetch(api.studentDocumentDownloadUrl(studentId!, doc.id), {
                          headers: api.accessToken
                            ? { Authorization: `Bearer ${api.accessToken}` }
                            : {},
                        });
                        if (!res.ok) throw new Error('Falha ao baixar documento');
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = doc.originalFilename;
                        a.click();
                        URL.revokeObjectURL(url);
                      } catch (err) {
                        message.error(err instanceof Error ? err.message : 'Erro no download');
                      }
                    }}
                  >
                    {doc.originalFilename}
                  </a>
                </Typography.Text>
              ))}
            </Space>
          ) : null}
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <div
                className={`abda-upload-card${
                  fichaFiles.length || hasExistingFicha ? ' abda-upload-card--ready' : ''
                }`}
              >
                <div className="abda-upload-card__label">
                  {fichaFiles.length || hasExistingFicha ? <CheckCircleFilled /> : null}
                  Ficha de Cadastro (assinada)
                  {isEdit && hasExistingFicha && !fichaFiles.length ? ' — já anexada' : ''}
                </div>
                <Upload.Dragger
                  multiple={false}
                  maxCount={1}
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  fileList={fichaFiles}
                  beforeUpload={() => false}
                  onChange={({ fileList }) => setFichaFiles(fileList.slice(-1))}
                >
                  <p className="ant-upload-drag-icon">
                    <InboxOutlined />
                  </p>
                  <p className="ant-upload-text">Solte o arquivo ou clique</p>
                  <p className="ant-upload-hint">Instituto ABDA</p>
                </Upload.Dragger>
              </div>
            </Col>
            <Col xs={24} md={12}>
              <div
                className={`abda-upload-card${
                  prontuarioFiles.length || hasExistingProntuario ? ' abda-upload-card--ready' : ''
                }`}
              >
                <div className="abda-upload-card__label">
                  {prontuarioFiles.length || hasExistingProntuario ? <CheckCircleFilled /> : null}
                  Prontuário de Identificação (assinado)
                  {isEdit && hasExistingProntuario && !prontuarioFiles.length
                    ? ' — já anexado'
                    : ''}
                </div>
                <Upload.Dragger
                  multiple={false}
                  maxCount={1}
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  fileList={prontuarioFiles}
                  beforeUpload={() => false}
                  onChange={({ fileList }) => setProntuarioFiles(fileList.slice(-1))}
                >
                  <p className="ant-upload-drag-icon">
                    <InboxOutlined />
                  </p>
                  <p className="ant-upload-text">Solte o arquivo ou clique</p>
                  <p className="ant-upload-hint">Acompanhamento social</p>
                </Upload.Dragger>
              </div>
            </Col>
          </Row>
          {!docsReady ? (
            <Typography.Text type="secondary" className="abda-doc-optional">
              Documentos são recomendados; você pode salvar o cadastro e anexá-los depois se
              preferir.
            </Typography.Text>
          ) : null}
        </section>

        <section id="sec-consentimento" className="abda-form-section abda-surface-panel abda-form-section--legal">
          <SectionTitle
            step={6}
            title="Consentimento e assinaturas"
            hint="Obrigatório para autorizar o estudo e o tratamento de dados (LGPD)."
          />
          <div className="abda-consent-box">
            <Form.Item
              name="lgpdConsent"
              valuePropName="checked"
              rules={[
                {
                  validator: (_, v) =>
                    v
                      ? Promise.resolve()
                      : Promise.reject(new Error('Consentimento LGPD obrigatório')),
                },
              ]}
            >
              <Checkbox>
                Autorizo o tratamento dos dados pessoais conforme a LGPD (Lei nº 13.709/2018)
                para matrícula e comunicação institucional.
              </Checkbox>
            </Form.Item>
            <Form.Item
              name="enrollmentConsent"
              valuePropName="checked"
              rules={[
                {
                  validator: (_, v) =>
                    v
                      ? Promise.resolve()
                      : Promise.reject(new Error('Autorização para estudar é obrigatória')),
                },
              ]}
            >
              <Checkbox>
                Autorizo a participação do(a) aluno(a) nas atividades do Instituto Abda /
                Musicalizar.
              </Checkbox>
            </Form.Item>
          </div>
          <Row gutter={[16, 0]}>
            <Col xs={24} md={12}>
              <Form.Item
                name="consentSignerRole"
                label="Quem assina"
                rules={[{ required: true, message: 'Informe o assinante' }]}
              >
                <Select
                  size="large"
                  disabled={isMinor}
                  options={[
                    { value: 'SELF', label: 'Aluno(a) maior de 18 anos' },
                    {
                      value: 'LEGAL_GUARDIAN',
                      label: 'Pais / tutores / representante legal',
                    },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="consentSignedPlace"
                label="Local da assinatura"
                rules={[{ required: true, message: 'Informe o local' }]}
              >
                <Input size="large" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="signerFullName"
                label="Nome completo do assinante"
                rules={[{ required: true, message: 'Informe quem assina' }]}
              >
                <Input
                  size="large"
                  placeholder={isMinor ? 'Nome do responsável' : 'Nome do aluno(a)'}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="instituteRepresentativeName"
                label="Representante do Instituto Abda"
              >
                <Input size="large" placeholder="Quem recebeu a ficha" />
              </Form.Item>
            </Col>
          </Row>
        </section>

        <div className="abda-form-footer">
          <Typography.Text type="secondary" className="abda-form-footer__hint">
            {isMinor
              ? 'Menor de idade: responsável e consentimento são obrigatórios.'
              : 'Revise os dados e confirme os consentimentos antes de salvar.'}
          </Typography.Text>
          <Space wrap>
            <Button onClick={() => navigate('/alunos')} disabled={saving} size="large">
              Cancelar
            </Button>
            <Button type="primary" htmlType="submit" loading={saving} size="large">
              {isEdit ? 'Salvar alterações' : 'Salvar ficha e autorizar estudo'}
            </Button>
          </Space>
        </div>
      </Form>

      {isEdit && studentId ? (
        <StudentAssessmentsBlock studentId={studentId} />
      ) : null}

      {isEdit && studentId ? (
        <StudentEnrollModal
          open={enrollOpen}
          onClose={() => setEnrollOpen(false)}
          studentId={studentId}
          studentName={String(fullName ?? editInitialValues?.fullName ?? 'Aluno')}
          studyAuthorized={studyAuthorized}
        />
      ) : null}
    </div>
  );
}
