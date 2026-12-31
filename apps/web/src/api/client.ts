export type Role = 'COORDINATOR' | 'TEACHER' | 'SYSTEM_ANALYST';

export type AuthUser = {
  id: string;
  email: string;
  role: Role;
  roleLabel: string;
  displayName: string;
  isTeacher: boolean;
};

export type TeacherSummary = AuthUser & { isActive: boolean };

export type TeacherAddress = {
  cep: string | null;
  addressStreet: string | null;
  addressNumber: string | null;
  addressComplement: string | null;
  addressNeighborhood: string | null;
  addressCity: string | null;
  addressUf: string | null;
};

export type TeacherDetail = TeacherSummary & TeacherAddress & { cpf: string; phoneE164: string };

export type WhatsAppMode = 'fake' | 'cloud';

export type WhatsAppConfig = {
  provider: WhatsAppMode;
  sendingEnabled: boolean;
  phoneNumberId: string | null;
  apiVersion: string;
  messageFormat: 'template' | 'text';
  templateName: string | null;
  templateLanguage: string;
  templateParams: 0 | 1 | 2;
};

export type WhatsAppTestResult = { ok: boolean; detail: string };

export type WhatsAppSettings = WhatsAppConfig & {
  hasAccessToken: boolean;
  accessTokenHint: string | null;
  tokenUnreadable: boolean;
  source: 'default' | 'env' | 'database';
  lastCheck: (WhatsAppTestResult & { at: string }) | null;
  updatedAt: string | null;
  updatedBy: string | null;
  queue: {
    pending: number;
    sentLast7Days: number;
    failedLast7Days: number;
    lastError: { message: string; at: string } | null;
  };
};

export type NoticeChannel = { mode: WhatsAppMode; paused: boolean };

type Json = Record<string, unknown>;

type ValidationDetail = { loc?: (string | number)[]; msg?: string };

export class ApiError extends Error {
  readonly status: number;
  /** Mensagens de validação da API por campo do corpo da requisição. */
  readonly fieldErrors: Record<string, string>;

  constructor(body: unknown, status: number) {
    super(errorMessage(body, status));
    this.status = status;
    this.fieldErrors = {};
    const details = (body as { error?: { details?: unknown } } | null)?.error?.details;
    if (!Array.isArray(details)) return;
    for (const d of details as ValidationDetail[]) {
      const [where, field] = d.loc ?? [];
      if (where === 'body' && typeof field === 'string' && d.msg) {
        this.fieldErrors[field] ??= d.msg.replace(/^Value error, /, '');
      }
    }
  }
}

const BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

function errorMessage(body: unknown, status: number): string {
  if (body && typeof body === 'object' && 'error' in body) {
    const err = (body as { error?: { message?: string } }).error;
    if (err?.message) return err.message;
  }
  return `Erro ${status}`;
}

export class ApiClient {
  accessToken: string | null = null;
  user: AuthUser | null = null;

  get role(): Role | '' {
    return this.user?.role ?? '';
  }

  get isStaff(): boolean {
    return this.role === 'COORDINATOR' || this.role === 'SYSTEM_ANALYST';
  }

  get isSystemAnalyst(): boolean {
    return this.role === 'SYSTEM_ANALYST';
  }

  get hasTeacherProfile(): boolean {
    return !!this.user?.isTeacher;
  }

  private headers(): HeadersInit {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.accessToken) h.Authorization = `Bearer ${this.accessToken}`;
    return h;
  }

  private async request<T = Json>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: this.headers(),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as unknown) : {};
    if (!res.ok) throw new ApiError(parsed, res.status);
    return parsed as T;
  }

  async login(email: string, password: string): Promise<AuthUser> {
    const res = await this.request<{
      data: { accessToken: string; user: AuthUser };
    }>('POST', '/auth/login', { email, password });
    this.accessToken = res.data.accessToken;
    this.user = res.data.user;
    sessionStorage.setItem('abda_token', this.accessToken);
    sessionStorage.setItem('abda_user', JSON.stringify(this.user));
    return this.user;
  }

  restore(): boolean {
    const token = sessionStorage.getItem('abda_token');
    const userRaw = sessionStorage.getItem('abda_user');
    if (!token || !userRaw) return false;
    this.accessToken = token;
    this.user = JSON.parse(userRaw) as AuthUser;
    return true;
  }

  logout(): void {
    this.accessToken = null;
    this.user = null;
    sessionStorage.removeItem('abda_token');
    sessionStorage.removeItem('abda_user');
  }

  updateSessionUser({ id, email, role, roleLabel, displayName, isTeacher }: AuthUser) {
    this.user = { id, email, role, roleLabel, displayName, isTeacher };
    sessionStorage.setItem('abda_user', JSON.stringify(this.user));
  }

  listTeachers() {
    return this.request<{ data: TeacherSummary[] }>('GET', '/teachers').then((r) => r.data);
  }

  getTeacher(id: string) {
    return this.request<{ data: TeacherDetail }>('GET', `/teachers/${id}`).then((r) => r.data);
  }

  createTeacher(payload: Json) {
    return this.request<{ data: TeacherDetail }>('POST', '/teachers', payload).then((r) => r.data);
  }

  updateTeacher(id: string, payload: Json) {
    return this.request<{ data: TeacherDetail }>('PATCH', `/teachers/${id}`, payload).then(
      (r) => r.data,
    );
  }

  attachTeacher(payload: Json) {
    return this.request<{ data: Json }>('POST', '/teachers/attach', payload).then((r) => r.data);
  }

  listUsers() {
    return this.request<{ data: Json[] }>('GET', '/users').then((r) => r.data);
  }

  createStaffUser(payload: Json) {
    return this.request<{ data: Json }>('POST', '/users', payload).then((r) => r.data);
  }

  updateUser(id: string, payload: Json) {
    return this.request<{ data: Json }>('PATCH', `/users/${id}`, payload).then((r) => r.data);
  }

  listStudents() {
    return this.request<{ data: Json[] }>('GET', '/students').then((r) => r.data);
  }

  getStudent(id: string) {
    return this.request<{ data: Json }>('GET', `/students/${id}`).then((r) => r.data);
  }

  createStudent(payload: Json) {
    return this.request<{ data: Json }>('POST', '/students', payload).then((r) => r.data);
  }

  updateStudent(id: string, payload: Json) {
    return this.request<{ data: Json }>('PATCH', `/students/${id}`, payload).then((r) => r.data);
  }

  uploadStudentDocument(studentId: string, kind: 'REGISTRATION_FORM' | 'SOCIAL_RECORD', file: File) {
    const body = new FormData();
    body.append('kind', kind);
    body.append('file', file);
    const headers: Record<string, string> = {};
    if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;
    return fetch(`${BASE}/students/${studentId}/documents`, {
      method: 'POST',
      headers,
      body,
    }).then(async (res) => {
      const text = await res.text();
      const parsed = text ? (JSON.parse(text) as unknown) : {};
      if (!res.ok) throw new Error(errorMessage(parsed, res.status));
      return (parsed as { data: Json }).data;
    });
  }

  listStudentDocuments(studentId: string) {
    return this.request<{ data: Json[] }>('GET', `/students/${studentId}/documents`).then(
      (r) => r.data,
    );
  }

  studentDocumentDownloadUrl(studentId: string, documentId: string) {
    return `${BASE}/students/${studentId}/documents/${documentId}/download`;
  }

  listClassGroups() {
    return this.request<{ data: Json[] }>('GET', '/class-groups').then((r) => r.data);
  }

  createClassGroup(payload: Json) {
    return this.request<{ data: Json }>('POST', '/class-groups', payload).then((r) => r.data);
  }

  updateClassGroup(id: string, payload: Json) {
    return this.request<{ data: Json }>('PATCH', `/class-groups/${id}`, payload).then((r) => r.data);
  }

  listEnrollments(classGroupId: string) {
    return this.request<{ data: Json[] }>('GET', `/class-groups/${classGroupId}/enrollments`).then(
      (r) => r.data,
    );
  }

  enroll(classGroupId: string, studentId: string, enrolledAt: string) {
    return this.request<{ data: Json }>('POST', `/class-groups/${classGroupId}/enrollments`, {
      studentId,
      enrolledAt,
    }).then((r) => r.data);
  }

  updateEnrollment(enrollmentId: string, payload: Json) {
    return this.request<{ data: Json }>('PATCH', `/enrollments/${enrollmentId}`, payload).then(
      (r) => r.data,
    );
  }

  listAttendance(classGroupId: string, from?: string, to?: string) {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const suffix = qs.toString() ? `?${qs}` : '';
    return this.request<{ data: Json[] }>(
      'GET',
      `/class-groups/${classGroupId}/attendance-sessions${suffix}`,
    ).then((r) => r.data);
  }

  createAttendance(classGroupId: string, payload: Json) {
    return this.request<{ data: Json }>(
      'POST',
      `/class-groups/${classGroupId}/attendance-sessions`,
      payload,
    ).then((r) => r.data);
  }

  private async downloadBlob(pathWithQuery: string, fallbackName: string): Promise<void> {
    const res = await fetch(`${BASE}${pathWithQuery}`, {
      headers: this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {},
    });
    if (!res.ok) {
      const text = await res.text();
      let parsed: unknown = {};
      try {
        parsed = text ? JSON.parse(text) : {};
      } catch {
        parsed = {};
      }
      throw new Error(errorMessage(parsed, res.status));
    }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(cd);
    const filename = match?.[1] ?? fallbackName;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  downloadAttendanceCsv(params: { from: string; to: string; classGroupId?: string }) {
    const qs = new URLSearchParams({ from: params.from, to: params.to });
    if (params.classGroupId) qs.set('classGroupId', params.classGroupId);
    return this.downloadBlob(`/accountability/attendance.csv?${qs}`, 'frequencia.csv');
  }

  downloadAttendanceSheetPdf(params: {
    classGroupId: string;
    year: number;
    month: number;
    signed?: boolean;
  }) {
    const qs = new URLSearchParams({
      classGroupId: params.classGroupId,
      year: String(params.year),
      month: String(params.month),
    });
    if (params.signed) qs.set('signed', 'true');
    return this.downloadBlob(`/accountability/attendance-sheet.pdf?${qs}`, 'lista_presenca.pdf');
  }

  downloadClassDiaryPdf(params: {
    classGroupId: string;
    year: number;
    month: number;
    signed?: boolean;
  }) {
    const qs = new URLSearchParams({
      classGroupId: params.classGroupId,
      year: String(params.year),
      month: String(params.month),
    });
    if (params.signed) qs.set('signed', 'true');
    return this.downloadBlob(`/accountability/class-diary.pdf?${qs}`, 'diario.pdf');
  }

  async servedPublicJson(from: string, to: string) {
    const qs = new URLSearchParams({ from, to, format: 'json' });
    return this.request<{ data: Json }>('GET', `/accountability/served-public?${qs}`).then(
      (r) => r.data,
    );
  }

  downloadServedPublic(params: { from: string; to: string; format: 'csv' | 'pdf' }) {
    const qs = new URLSearchParams({
      from: params.from,
      to: params.to,
      format: params.format,
    });
    return this.downloadBlob(
      `/accountability/served-public?${qs}`,
      params.format === 'pdf' ? 'publico.pdf' : 'publico.csv',
    );
  }

  listAssessments(params?: { studentId?: string; classGroupId?: string }) {
    const qs = new URLSearchParams();
    if (params?.studentId) qs.set('studentId', params.studentId);
    if (params?.classGroupId) qs.set('classGroupId', params.classGroupId);
    const suffix = qs.toString() ? `?${qs}` : '';
    return this.request<{ data: Json[] }>('GET', `/assessments${suffix}`).then((r) => r.data);
  }

  createAssessment(payload: Json) {
    return this.request<{ data: Json }>('POST', '/assessments', payload).then((r) => r.data);
  }

  createAssessmentsBatch(payload: Json) {
    return this.request<{ data: Json[] }>('POST', '/assessments/batch', payload).then((r) => r.data);
  }

  updateAssessment(id: string, payload: Json) {
    return this.request<{ data: Json }>('PATCH', `/assessments/${id}`, payload).then((r) => r.data);
  }

  noticeChannel() {
    return this.request<{ data: NoticeChannel }>('GET', '/notices/channel').then((r) => r.data);
  }

  getWhatsAppSettings() {
    return this.request<{ data: WhatsAppSettings }>('GET', '/settings/whatsapp').then((r) => r.data);
  }

  saveWhatsAppSettings(payload: WhatsAppConfig & { accessToken?: string }) {
    return this.request<{ data: WhatsAppSettings }>('PUT', '/settings/whatsapp', payload).then((r) => r.data);
  }

  removeWhatsAppToken() {
    return this.request<{ data: WhatsAppSettings }>('DELETE', '/settings/whatsapp/token').then((r) => r.data);
  }

  checkWhatsApp() {
    return this.request<{ data: WhatsAppSettings }>('POST', '/settings/whatsapp/check').then((r) => r.data);
  }

  sendWhatsAppTest(phoneE164: string) {
    return this.request<{ data: WhatsAppTestResult }>('POST', '/settings/whatsapp/test-message', {
      phoneE164,
    }).then((r) => r.data);
  }

  createNotice(payload: Json) {
    return this.request<{ data: Json }>('POST', '/notices', payload).then((r) => r.data);
  }

  noticeJobs(noticeId: string) {
    return this.request<{ data: Json[] }>('GET', `/notices/${noticeId}/jobs`).then((r) => r.data);
  }

  calendarDay(date: string, classGroupId?: string) {
    const qs = new URLSearchParams({ date });
    if (classGroupId) qs.set('classGroupId', classGroupId);
    return this.request<{ data: Json }>('GET', `/calendar/day?${qs}`).then((r) => r.data);
  }

  calendarRange(params: {
    from: string;
    to: string;
    classGroupId?: string;
    onlyNonSchool?: boolean;
  }) {
    const qs = new URLSearchParams({ from: params.from, to: params.to });
    if (params.classGroupId) qs.set('classGroupId', params.classGroupId);
    if (params.onlyNonSchool) qs.set('onlyNonSchool', 'true');
    return this.request<{ data: Json }>('GET', `/calendar/range?${qs}`).then((r) => r.data);
  }

  listCalendarBreaks(params?: { from?: string; to?: string; classGroupId?: string }) {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.classGroupId) qs.set('classGroupId', params.classGroupId);
    const suffix = qs.toString() ? `?${qs}` : '';
    return this.request<{ data: Json[] }>('GET', `/calendar/breaks${suffix}`).then((r) => r.data);
  }

  createCalendarBreak(payload: Json) {
    return this.request<{ data: Json }>('POST', '/calendar/breaks', payload).then((r) => r.data);
  }

  deleteCalendarBreak(id: string) {
    return this.request<void>('DELETE', `/calendar/breaks/${id}`);
  }

  signingStatus() {
    return this.request<{ data: Json }>('GET', '/accountability/signing-status').then((r) => r.data);
  }

  indicators(params: { from: string; to: string; classGroupId?: string; threshold?: number }) {
    const qs = periodQuery(params);
    if (params.threshold) qs.set('threshold', String(params.threshold));
    return this.request<{ data: Json }>('GET', `/accountability/indicators?${qs}`).then((r) => r.data);
  }

  downloadIndicatorsPdf(params: { from: string; to: string; classGroupId?: string; threshold?: number }) {
    const qs = periodQuery(params);
    qs.set('format', 'pdf');
    if (params.threshold) qs.set('threshold', String(params.threshold));
    return this.downloadBlob(`/accountability/indicators?${qs}`, 'indicadores.pdf');
  }

  territory(from: string, to: string) {
    const qs = periodQuery({ from, to });
    return this.request<{ data: Json }>('GET', `/accountability/territory?${qs}`).then((r) => r.data);
  }

  downloadTerritoryCsv(from: string, to: string) {
    const qs = periodQuery({ from, to });
    qs.set('format', 'csv');
    return this.downloadBlob(`/accountability/territory?${qs}`, 'territorio.csv');
  }

  downloadExecutionReport(params: { from: string; to: string; classGroupId?: string }) {
    return this.downloadBlob(
      `/accountability/execution-report.docx?${periodQuery(params)}`,
      'relatorio_execucao.docx',
    );
  }

  downloadDeliveryPackage(params: { from: string; to: string; classGroupId?: string }) {
    return this.downloadBlob(`/accountability/package.zip?${periodQuery(params)}`, 'pacote.zip');
  }

  retentionReport() {
    return this.request<{ data: Json }>('GET', '/accountability/retention').then((r) => r.data);
  }

  downloadRetentionCsv() {
    return this.downloadBlob('/accountability/retention?format=csv', 'retencao.csv');
  }

  anonymizeStudents(studentIds: string[], dryRun: boolean) {
    return this.request<{ data: Json }>('POST', '/accountability/retention/anonymize', {
      studentIds,
      dryRun,
    }).then((r) => r.data);
  }

  publicTransparency(year?: number) {
    const suffix = year ? `?year=${year}` : '';
    return this.request<{ data: Json }>('GET', `/public/transparency${suffix}`).then((r) => r.data);
  }

  publicTransparencyPdfUrl(year: number) {
    return `${BASE}/public/transparency?year=${year}&format=pdf`;
  }
}

function periodQuery(params: { from: string; to: string; classGroupId?: string }) {
  const qs = new URLSearchParams({ from: params.from, to: params.to });
  if (params.classGroupId) qs.set('classGroupId', params.classGroupId);
  return qs;
}

export const api = new ApiClient();
