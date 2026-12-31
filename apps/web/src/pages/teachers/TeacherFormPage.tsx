import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  CopyOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  HomeOutlined,
  IdcardOutlined,
  KeyOutlined,
  LockOutlined,
  PlusOutlined,
  ThunderboltOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Col, Form, Input, Radio, Result, Row, Select, Skeleton, Space, Switch, Tag, message } from 'antd';
import type { Rule } from 'antd/es/form';
import { useCallback, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api, type TeacherAddress, type TeacherDetail, type TeacherSummary } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import {
  BRAZIL_UFS,
  formatCep,
  formatCpf,
  formatPhone,
  isValidCpf,
  isValidMobile,
  onlyDigits,
} from '../../utils/brFormats';
import {
  ADDRESS_KEYS,
  ROLES,
  SENSITIVE_KEYS,
  canEditTeacher,
  errorText,
  generatePassword,
  hasAddress,
  initials,
  loadActiveClasses,
  pendingChanges,
  roleName,
  sensitivePayload,
  sensitiveValues,
  type TeacherClass,
  type TeacherValues,
} from './teacherForm';

const LIST = '/professores';

const required = (msg: string): Rule => ({ required: true, whitespace: true, message: msg });

const check = (valid: (v: string) => boolean, msg: string): Rule => ({
  validator: (_, v?: string) => (!v || valid(v) ? Promise.resolve() : Promise.reject(new Error(msg))),
});

const isEmail = (v: string | undefined) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v?.trim() ?? '');

function Section({
  id,
  icon,
  title,
  hint,
  action,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  hint: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="abda-surface-panel abda-teacher-section" aria-labelledby={id}>
      <header className="abda-teacher-section__head">
        <span className="abda-teacher-section__icon" aria-hidden>
          {icon}
        </span>
        <div className="abda-teacher-section__copy">
          <h2 id={id}>{title}</h2>
          <p>{hint}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function BackLink({ onClick }: { onClick?: (e: MouseEvent) => void }) {
  return (
    <Link to={LIST} className="abda-teacher-back" onClick={onClick}>
      <ArrowLeftOutlined aria-hidden /> Professores
    </Link>
  );
}

type Loaded = { teachers: TeacherSummary[]; classes: TeacherClass[] | null };

export function TeacherFormPage() {
  const { teacherId } = useParams<{ teacherId?: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [teachers, classes] = await Promise.all([
        api.listTeachers(),
        teacherId ? loadActiveClasses().catch(() => null) : Promise.resolve([]),
      ]);
      setData({ teachers, classes });
    } catch (e) {
      setError(errorText(e, 'Erro desconhecido'));
    }
  }, [teacherId]);

  useEffect(() => {
    window.scrollTo(0, 0);
    void load();
  }, [load]);

  const backButton = <Button onClick={() => navigate(LIST)}>Voltar aos professores</Button>;

  if (error) {
    return (
      <Result
        status="error"
        title="Não foi possível carregar os dados"
        subTitle={error}
        extra={[
          <Button key="retry" type="primary" onClick={() => void load()}>
            Tentar novamente
          </Button>,
          <span key="back">{backButton}</span>,
        ]}
      />
    );
  }
  if (!data) {
    return (
      <div className="abda-teacher-page abda-surface-panel" aria-busy="true">
        <Skeleton active avatar paragraph={{ rows: 8 }} />
      </div>
    );
  }

  const teacher = teacherId ? data.teachers.find((t) => t.id === teacherId) : undefined;
  if (teacherId && !teacher) {
    return <Result status="404" title="Professor não encontrado" extra={backButton} />;
  }
  if (teacher && !canEditTeacher(teacher)) {
    return (
      <Result
        status="403"
        title="Edição restrita"
        subTitle="Somente um Analista de Sistemas altera esta conta."
        extra={backButton}
      />
    );
  }
  return (
    <TeacherForm
      teacher={teacher}
      teachers={data.teachers}
      classes={data.classes ? data.classes.filter((c) => c.teacherId === teacherId) : null}
    />
  );
}

function TeacherForm({
  teacher,
  teachers,
  classes,
}: {
  teacher?: TeacherSummary;
  teachers: TeacherSummary[];
  classes: TeacherClass[] | null;
}) {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [form] = Form.useForm<TeacherValues>();
  const isEdit = Boolean(teacher);
  const isSelf = isEdit && teacher?.id === user?.id;

  const [initialValues] = useState<Partial<TeacherValues>>(() =>
    teacher
      ? { displayName: teacher.displayName, email: teacher.email, role: teacher.role, isActive: teacher.isActive }
      : { role: 'TEACHER' },
  );
  const values: Partial<TeacherValues> =
    (Form.useWatch([], { form, preserve: true }) as Partial<TeacherValues> | undefined) ?? initialValues;

  const [detail, setDetail] = useState<TeacherDetail | null>(null);
  const [showSensitive, setShowSensitive] = useState(!isEdit);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(!isEdit);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [leavingTo, setLeavingTo] = useState<{ path: string; state?: unknown } | null>(null);

  const changes = teacher ? pendingChanges(teacher, detail, values) : [];
  const dirty = teacher
    ? changes.length > 0
    : Boolean(values.displayName || values.email || values.password || values.cpf || values.phoneE164 || hasAddress(values));
  const deactivating = Boolean(teacher?.isActive) && values.isActive === false;
  const sensitiveMounted = !isEdit || detail !== null;
  const successors = teachers.filter((t) => t.isActive && t.id !== teacher?.id);
  const roles = ROLES.filter((r) => r.value !== 'SYSTEM_ANALYST' || api.isSystemAnalyst);

  useEffect(() => {
    if (!dirty || saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving]);

  const leave = (path: string, state?: unknown) => (e?: MouseEvent) => {
    if (e && (e.metaKey || e.ctrlKey)) return;
    e?.preventDefault();
    if (dirty) setLeavingTo({ path, state });
    else navigate(path, { state });
  };

  const toggleSensitive = async () => {
    if (detail || !teacher) {
      setShowSensitive((v) => !v);
      return;
    }
    setLoadingDetail(true);
    try {
      const loaded = await api.getTeacher(teacher.id);
      const loadedValues = sensitiveValues(loaded);
      form.setFieldsValue(loadedValues);
      setAddressOpen(hasAddress(loadedValues));
      setDetail(loaded);
      setShowSensitive(true);
    } catch (e) {
      message.error(errorText(e, 'Erro ao carregar dados do professor'));
    } finally {
      setLoadingDetail(false);
    }
  };

  const revealInvalid = (names: string[]) => {
    if (names.some((n) => SENSITIVE_KEYS.includes(n))) setShowSensitive(true);
    if (names.some((n) => (ADDRESS_KEYS as string[]).includes(n))) setAddressOpen(true);
  };

  const dismissNotices = () => {
    setSubmitError(null);
    setLeavingTo(null);
  };

  const clearAddress = () => {
    dismissNotices();
    form.setFields(ADDRESS_KEYS.map((name) => ({ name, value: undefined, errors: [] })));
    setAddressOpen(false);
  };

  const fillGeneratedPassword = () => {
    dismissNotices();
    form.setFields([{ name: 'password', value: generatePassword(), errors: [] }]);
    setPasswordVisible(true);
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(values.password ?? '');
      message.success('Senha copiada');
    } catch {
      setPasswordVisible(true);
      message.info('Selecione a senha no campo e copie manualmente');
    }
  };

  const addressRule: Rule = ({ getFieldsValue }) => ({
    validator: (_, v?: string) =>
      v?.trim() || !hasAddress(getFieldsValue(ADDRESS_KEYS))
        ? Promise.resolve()
        : Promise.reject(new Error('Obrigatório no endereço')),
  });

  const emailTaken: Rule = {
    validator: (_, v?: string) =>
      teachers.some((t) => t.email.toLowerCase() === v?.trim().toLowerCase())
        ? Promise.reject(new Error('Este e-mail já está cadastrado'))
        : Promise.resolve(),
  };

  const showSubmitError = (e: unknown) => {
    const text = errorText(e, 'Erro ao salvar');
    let fields: Record<string, string> = e instanceof ApiError ? { ...e.fieldErrors } : {};
    if (fields.email) fields.email = 'E-mail inválido';
    if (e instanceof ApiError && e.status === 409) {
      if (text.includes('CPF')) fields = { cpf: text };
      else if (text.includes('E-mail')) fields = { email: text };
    }
    const entries = Object.entries(fields);
    if (entries.length === 0) {
      setSubmitError(text);
      return;
    }
    revealInvalid(entries.map(([name]) => name));
    form.setFields(entries.map(([name, msg]) => ({ name: name as keyof TeacherValues, errors: [msg] })));
    setSubmitError('Revise os campos destacados.');
    requestAnimationFrame(() => form.scrollToField(entries[0][0], { block: 'center' }));
  };

  const submit = async () => {
    setSubmitError(null);
    setLeavingTo(null);
    const v = form.getFieldsValue(true) as TeacherValues;
    setSaving(true);
    try {
      const saved = teacher
        ? await api.updateTeacher(
            teacher.id,
            Object.assign({}, ...pendingChanges(teacher, detail, v).map((c) => c.payload)),
          )
        : await api.createTeacher({
            displayName: v.displayName.trim(),
            email: v.email.trim(),
            password: v.password,
            role: v.role,
            ...sensitivePayload(v),
          });
      message.success(isEdit ? 'Alterações salvas' : 'Professor cadastrado');
      if (isSelf) {
        api.updateSessionUser(saved);
        refreshUser();
        if (!api.isStaff) {
          navigate('/turmas', { replace: true });
          return;
        }
      }
      navigate(LIST, { replace: true, state: { highlightId: saved.id } });
    } catch (e) {
      showSubmitError(e);
      setSaving(false);
    }
  };

  const addressItem = (name: keyof TeacherAddress, label: string, span: number, optional = false) => (
    <Col xs={24} sm={span}>
      <Form.Item name={name} label={label} rules={optional ? [] : [addressRule]}>
        {name === 'addressUf' ? (
          <Select showSearch allowClear placeholder="UF" options={BRAZIL_UFS.map((uf) => ({ value: uf, label: uf }))} />
        ) : (
          <Input />
        )}
      </Form.Item>
    </Col>
  );

  const checklist = [
    { label: 'Nome', done: (values.displayName?.trim().length ?? 0) >= 2 },
    { label: 'E-mail', done: isEmail(values.email) },
    { label: 'Senha inicial', done: (values.password?.length ?? 0) >= 8 },
    { label: 'CPF', done: isValidCpf(values.cpf) },
    { label: 'Celular', done: isValidMobile(values.phoneE164) },
  ];
  const remaining = checklist.filter((c) => !c.done).length;

  let footerHint: string;
  if (isEdit) {
    footerHint =
      changes.length === 0
        ? 'Nenhuma alteração pendente'
        : changes.length === 1
          ? '1 alteração pendente'
          : `${changes.length} alterações pendentes`;
  } else {
    footerHint =
      remaining === 0
        ? 'Tudo pronto para cadastrar'
        : remaining === 1
          ? 'Falta 1 campo obrigatório'
          : `Faltam ${remaining} campos obrigatórios`;
  }

  const shownName = values.displayName?.trim();
  const shownActive = values.isActive ?? true;

  return (
    <div className="abda-teacher-page">
      <BackLink onClick={leave(LIST)} />
      <header className="abda-teacher-header">
        <h1>{teacher ? teacher.displayName : 'Novo professor'}</h1>
        <p>
          {teacher
            ? 'Atualize os dados, o acesso e as informações pessoais.'
            : 'Cadastre quem dá aula no instituto. A conta já sai pronta para o primeiro acesso.'}
        </p>
      </header>

      <Form<TeacherValues>
        form={form}
        name="teacher"
        layout="vertical"
        requiredMark={false}
        autoComplete="off"
        scrollToFirstError={{ block: 'center' }}
        initialValues={initialValues}
        onValuesChange={dismissNotices}
        onFinish={submit}
        onFinishFailed={({ errorFields }) => {
          revealInvalid(errorFields.map((f) => String(f.name[0])));
          setSubmitError('Revise os campos destacados.');
        }}
      >
        <div className="abda-teacher-layout">
          <div className="abda-teacher-main">
            <Section
              id="sec-identificacao"
              icon={<IdcardOutlined />}
              title="Identificação"
              hint="Como a pessoa aparece no sistema e qual e-mail usa para entrar."
            >
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="displayName"
                    label="Nome completo"
                    rules={[
                      required('Informe o nome'),
                      check((v) => v.trim().length >= 2, 'Mínimo de 2 caracteres'),
                    ]}
                  >
                    <Input placeholder="Ex.: Maria Souza" autoFocus={!isEdit && window.matchMedia('(pointer: fine)').matches} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="email"
                    label="E-mail de acesso"
                    validateTrigger={['onBlur', 'onSubmit']}
                    extra={isEdit ? 'Não pode ser alterado depois do cadastro.' : 'Confira bem: não poderá ser alterado depois.'}
                    rules={
                      isEdit
                        ? []
                        : [required('Informe o e-mail'), { type: 'email', message: 'E-mail inválido' }, emailTaken]
                    }
                  >
                    <Input
                      disabled={isEdit}
                      inputMode="email"
                      placeholder="nome@exemplo.com"
                      prefix={isEdit ? <LockOutlined aria-hidden /> : undefined}
                    />
                  </Form.Item>
                </Col>
              </Row>
            </Section>

            <Section
              id="sec-acesso"
              icon={<KeyOutlined />}
              title="Acesso ao sistema"
              hint="Define o que a pessoa pode ver e fazer."
            >
              <Form.Item name="role" label="Papel no sistema" rules={[{ required: true }]}>
                <Radio.Group className="abda-role-options">
                  {roles.map((r) => (
                    <Radio key={r.value} value={r.value} className="abda-role-option">
                      <strong>{r.label}</strong>
                      <span>{r.description}</span>
                    </Radio>
                  ))}
                </Radio.Group>
              </Form.Item>
              {isSelf && values.role && values.role !== teacher?.role && (
                <Alert
                  type="warning"
                  showIcon
                  className="abda-form-alert"
                  message="Você está alterando o seu próprio papel"
                  description="Ao salvar, você perde os acessos do papel atual e só outra pessoa poderá devolvê-los."
                />
              )}

              {passwordOpen ? (
                <Form.Item
                  label={isEdit ? 'Nova senha' : 'Senha inicial'}
                  htmlFor="teacher_password"
                  extra="Mínimo de 8 caracteres. Entregue a senha à pessoa por um canal seguro."
                >
                  <div className="abda-password-row">
                    <Form.Item
                      name="password"
                      noStyle
                      rules={[
                        ...(isEdit ? [] : [{ required: true, message: 'Informe a senha inicial' }]),
                        { min: 8, message: 'Mínimo de 8 caracteres' },
                      ]}
                    >
                      <Input.Password
                        autoComplete="new-password"
                        autoFocus={isEdit}
                        visibilityToggle={{ visible: passwordVisible, onVisibleChange: setPasswordVisible }}
                      />
                    </Form.Item>
                    <Space wrap size={8}>
                      <Button icon={<ThunderboltOutlined aria-hidden />} onClick={fillGeneratedPassword}>
                        Gerar senha
                      </Button>
                      <Button
                        icon={<CopyOutlined aria-hidden />}
                        aria-label="Copiar senha"
                        title="Copiar senha"
                        disabled={!values.password}
                        onClick={() => void copyPassword()}
                      />
                      {isEdit && (
                        <Button
                          type="text"
                          onClick={() => {
                            dismissNotices();
                            form.setFields([{ name: 'password', value: undefined, errors: [] }]);
                            setPasswordOpen(false);
                          }}
                        >
                          Manter atual
                        </Button>
                      )}
                    </Space>
                  </div>
                </Form.Item>
              ) : (
                <div className="abda-setting-row">
                  <div>
                    <strong>Senha</strong>
                    <p>A senha atual continua valendo.</p>
                  </div>
                  <Button onClick={() => setPasswordOpen(true)}>Redefinir senha</Button>
                </div>
              )}

              {isEdit && (
                <div className="abda-setting-row">
                  <div>
                    <label htmlFor="teacher_isActive">
                      <strong>Acesso ativo</strong>
                    </label>
                    <p>
                      {isSelf
                        ? 'Você não pode desativar a própria conta.'
                        : 'Ao desativar, a pessoa sai do sistema na hora. O histórico é mantido.'}
                    </p>
                  </div>
                  <Form.Item name="isActive" valuePropName="checked" noStyle>
                    <Switch disabled={isSelf} />
                  </Form.Item>
                </div>
              )}

              {deactivating && classes === null && (
                <Alert
                  type="warning"
                  showIcon
                  className="abda-form-alert"
                  message="Não foi possível verificar se este professor tem turmas ativas."
                />
              )}
              {deactivating && classes && classes.length > 0 && (
                <div className="abda-transfer">
                  <strong>
                    {classes.length === 1
                      ? 'Este professor é responsável por 1 turma ativa'
                      : `Este professor é responsável por ${classes.length} turmas ativas`}
                  </strong>
                  <p>{classes.map((c) => c.name).join(', ')}. Sem transferência, elas continuam no nome dele.</p>
                  {successors.length > 0 && (
                    <Form.Item name="transferClassesTo" label="Transferir turmas para (opcional)">
                      <Select
                        allowClear
                        showSearch
                        optionFilterProp="label"
                        placeholder="Manter com o professor atual"
                        options={successors.map((t) => ({ value: t.id, label: t.displayName }))}
                      />
                    </Form.Item>
                  )}
                </div>
              )}
            </Section>

            <Section
              id="sec-pessoais"
              icon={<LockOutlined />}
              title="Dados pessoais"
              hint="Visíveis apenas para a coordenação e analistas."
              action={
                isEdit && showSensitive ? (
                  <Button icon={<EyeInvisibleOutlined aria-hidden />} onClick={() => setShowSensitive(false)}>
                    Ocultar
                  </Button>
                ) : undefined
              }
            >
              {isEdit && !showSensitive && (
                <div className="abda-private">
                  <LockOutlined aria-hidden />
                  <p>CPF, celular e endereço estão ocultos. Revele só se precisar conferir ou alterar.</p>
                  <Button
                    icon={<EyeOutlined aria-hidden />}
                    loading={loadingDetail}
                    onClick={() => void toggleSensitive()}
                  >
                    Revelar dados
                  </Button>
                </div>
              )}

              {sensitiveMounted && (
                <div hidden={!showSensitive}>
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="cpf"
                        label="CPF"
                        normalize={formatCpf}
                        validateTrigger={['onBlur', 'onSubmit']}
                        rules={[required('Informe o CPF'), check(isValidCpf, 'CPF inválido')]}
                      >
                        <Input inputMode="numeric" placeholder="000.000.000-00" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="phoneE164"
                        label="Celular"
                        normalize={formatPhone}
                        validateTrigger={['onBlur', 'onSubmit']}
                        rules={[
                          required('Informe o celular'),
                          check(isValidMobile, 'Informe DDD e celular com 9 dígitos'),
                        ]}
                      >
                        <Input inputMode="tel" placeholder="(11) 98765-4321" />
                      </Form.Item>
                    </Col>
                  </Row>

                  {addressOpen ? (
                    <div className="abda-address">
                      <div className="abda-address__head">
                        <h3>
                          <HomeOutlined aria-hidden /> Endereço
                        </h3>
                        <Button type="link" danger onClick={clearAddress}>
                          Remover endereço
                        </Button>
                      </div>
                      <Row gutter={16}>
                        <Col xs={24} sm={8}>
                          <Form.Item
                            name="cep"
                            label="CEP"
                            normalize={formatCep}
                            validateTrigger={['onBlur', 'onSubmit']}
                            rules={[addressRule, check((v) => onlyDigits(v).length === 8, 'CEP inválido')]}
                          >
                            <Input inputMode="numeric" placeholder="00000-000" />
                          </Form.Item>
                        </Col>
                        {addressItem('addressStreet', 'Logradouro', 16)}
                        {addressItem('addressNumber', 'Número', 6)}
                        {addressItem('addressComplement', 'Complemento (opcional)', 18, true)}
                        {addressItem('addressNeighborhood', 'Bairro', 10)}
                        {addressItem('addressCity', 'Cidade', 9)}
                        {addressItem('addressUf', 'UF', 5)}
                      </Row>
                    </div>
                  ) : (
                    <Button
                      type="dashed"
                      icon={<PlusOutlined aria-hidden />}
                      className="abda-address__add"
                      onClick={() => setAddressOpen(true)}
                    >
                      Adicionar endereço (opcional)
                    </Button>
                  )}
                </div>
              )}
            </Section>
          </div>

          <aside className="abda-surface-panel abda-teacher-aside" aria-label="Resumo">
            <div className="abda-teacher-aside__profile">
              <span className="abda-teacher-avatar abda-teacher-avatar--lg" aria-hidden>
                {initials(shownName) || <UserOutlined />}
              </span>
              <div>
                <strong>{shownName || 'Nome do professor'}</strong>
                <span>{values.email?.trim() || 'E-mail de acesso'}</span>
              </div>
            </div>
            <Space size={4} wrap>
              <Tag color="blue">{roleName(values.role)}</Tag>
              {isEdit && (shownActive ? <Tag color="success">Ativo</Tag> : <Tag>Inativo</Tag>)}
            </Space>

            {isEdit ? (
              <>
                <h2>Turmas ativas</h2>
                {classes === null ? (
                  <p>Não foi possível carregar as turmas.</p>
                ) : classes.length === 0 ? (
                  <p>Nenhuma turma ativa.</p>
                ) : (
                  <ul className="abda-teacher-classes">
                    {classes.map((c) => (
                      <li key={c.id}>
                        <Link
                          to="/turmas"
                          state={{ selectedClassId: c.id }}
                          onClick={leave('/turmas', { selectedClassId: c.id })}
                        >
                          {c.name}
                        </Link>
                        {c.detail && <span>{c.detail}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                <h2>Alterações pendentes</h2>
                {changes.length === 0 ? (
                  <p>Nada mudou até agora.</p>
                ) : (
                  <ul className="abda-teacher-checklist abda-teacher-checklist--changes">
                    {changes.map((c) => (
                      <li key={c.label}>{c.label}</li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <>
                <h2>Campos obrigatórios</h2>
                <ul className="abda-teacher-checklist">
                  {checklist.map((c) => (
                    <li key={c.label} className={c.done ? 'is-done' : undefined}>
                      {c.done ? <CheckCircleFilled aria-label="Preenchido" /> : <i aria-label="Pendente" />}
                      {c.label}
                    </li>
                  ))}
                </ul>
                <p>Depois de cadastrar, você pode atribuir turmas a esta pessoa.</p>
              </>
            )}
          </aside>
        </div>

        <div className="abda-form-footer abda-teacher-footer">
          {leavingTo ? (
            <>
              <span role="alert" className="abda-teacher-footer__msg">
                <strong>Sair sem salvar?</strong> As alterações serão perdidas.
              </span>
              <Space wrap>
                <Button onClick={() => setLeavingTo(null)} autoFocus>
                  Continuar editando
                </Button>
                <Button danger onClick={() => navigate(leavingTo.path, { state: leavingTo.state })}>
                  Descartar
                </Button>
              </Space>
            </>
          ) : (
            <>
              <span
                role="status"
                className={`abda-teacher-footer__msg${submitError ? ' is-error' : ''}`}
              >
                {submitError ?? footerHint}
              </span>
              <Space wrap>
                <Button onClick={() => leave(LIST)()} disabled={saving}>
                  Cancelar
                </Button>
                <Button
                  type="primary"
                  danger={deactivating}
                  htmlType="submit"
                  loading={saving}
                  disabled={isEdit && changes.length === 0}
                >
                  {!isEdit ? 'Cadastrar professor' : deactivating ? 'Salvar e desativar' : 'Salvar alterações'}
                </Button>
              </Space>
            </>
          )}
        </div>
      </Form>
    </div>
  );
}
