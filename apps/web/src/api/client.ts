export type Role = 'COORDINATOR' | 'TEACHER' | 'SYSTEM_ANALYST';

export type AuthUser = {
  id: string;
  email: string;
  role: Role;
  roleLabel: string;
  displayName: string;
  isTeacher: boolean;
};

type Json = Record<string, unknown>;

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
    if (!res.ok) throw new Error(errorMessage(parsed, res.status));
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

  listTeachers() {
    return this.request<{ data: Json[] }>('GET', '/teachers').then((r) => r.data);
  }

  createTeacher(payload: Json) {
    return this.request<{ data: Json }>('POST', '/teachers', payload).then((r) => r.data);
  }

  updateTeacher(id: string, payload: Json) {
    return this.request<{ data: Json }>('PATCH', `/teachers/${id}`, payload).then((r) => r.data);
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

  createStudent(payload: Json) {
    return this.request<{ data: Json }>('POST', '/students', payload).then((r) => r.data);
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

  createAttendance(classGroupId: string, payload: Json) {
    return this.request<{ data: Json }>(
      'POST',
      `/class-groups/${classGroupId}/attendance-sessions`,
      payload,
    ).then((r) => r.data);
  }

  createAssessment(payload: Json) {
    return this.request<{ data: Json }>('POST', '/assessments', payload).then((r) => r.data);
  }

  createNotice(payload: Json) {
    return this.request<{ data: Json }>('POST', '/notices', payload).then((r) => r.data);
  }

  noticeJobs(noticeId: string) {
    return this.request<{ data: Json[] }>('GET', `/notices/${noticeId}/jobs`).then((r) => r.data);
  }
}

export const api = new ApiClient();
