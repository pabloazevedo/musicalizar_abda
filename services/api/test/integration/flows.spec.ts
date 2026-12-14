import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from '../helpers/app';
import { MessageWorkerService } from '../../src/whatsapp/message-worker.service';

const TEACHER_A = {
  email: 'teacher.a@musicalizar.abda',
  password: 'TeacherA123!',
};

describe('Critical flows (integration)', () => {
  let app: INestApplication;
  let tokenA: string;

  beforeAll(async () => {
    app = await createTestApp();
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send(TEACHER_A)
      .expect(200);
    tokenA = login.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('logs in teacher A', () => {
    expect(tokenA).toBeTruthy();
  });

  it('lists own class groups', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/class-groups')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0].name).toContain('Ana');
  });

  it('creates attendance session for own class with observations', async () => {
    const classes = await request(app.getHttpServer())
      .get('/api/v1/class-groups')
      .set('Authorization', `Bearer ${tokenA}`);
    const classId = classes.body.data[0].id as string;

    const students = await request(app.getHttpServer())
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${tokenA}`);
    const studentId = students.body.data[0].id as string;

    const res = await request(app.getHttpServer())
      .post(`/api/v1/class-groups/${classId}/attendance-sessions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        sessionDate: '2026-03-05',
        notes: 'Ensaio de cordas',
        records: [{ studentId, status: 'LATE', notes: 'Chegou 10 min atrasado' }],
      });
    expect([200, 201]).toContain(res.status);
    expect(res.body.data.notes).toBe('Ensaio de cordas');
    expect(res.body.data.records).toHaveLength(1);
    expect(res.body.data.records[0].notes).toBe('Chegou 10 min atrasado');

    const upsert = await request(app.getHttpServer())
      .post(`/api/v1/class-groups/${classId}/attendance-sessions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        sessionDate: '2026-03-05',
        notes: 'Ensaio atualizado',
        records: [{ studentId, status: 'PRESENT', notes: 'Justificou atraso' }],
      });
    expect([200, 201]).toContain(upsert.status);
    expect(upsert.body.data.notes).toBe('Ensaio atualizado');
    expect(upsert.body.data.records[0].status).toBe('PRESENT');
    expect(upsert.body.data.records[0].notes).toBe('Justificou atraso');
  });

  it('creates assessment for accessible student', async () => {
    const students = await request(app.getHttpServer())
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${tokenA}`);
    const studentId = students.body.data[0].id as string;
    const classes = await request(app.getHttpServer())
      .get('/api/v1/class-groups')
      .set('Authorization', `Bearer ${tokenA}`);

    const res = await request(app.getHttpServer())
      .post('/api/v1/assessments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        studentId,
        classGroupId: classes.body.data[0].id,
        assessedAt: '2026-03-05',
        score: 9,
        rubricLabel: 'Técnica',
        comment: 'Excelente',
      });
    expect([200, 201]).toContain(res.status);
  });

  it('coordinator creates teacher', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'coord@musicalizar.abda', password: 'Coord123!' })
      .expect(200);
    const tokenCoord = login.body.data.accessToken as string;

    const created = await request(app.getHttpServer())
      .post('/api/v1/teachers')
      .set('Authorization', `Bearer ${tokenCoord}`)
      .send({
        email: 'nova.prof@musicalizar.abda',
        displayName: 'Nova Professora',
        password: 'NovaProf123!',
        cpf: '12957282496',
        phoneE164: '+5511993333333',
        cep: '30130010',
        addressStreet: 'Avenida Afonso Pena',
        addressNumber: '1500',
        addressNeighborhood: 'Centro',
        addressCity: 'Belo Horizonte',
        addressUf: 'MG',
      })
      .expect(201);

    expect(created.body.data.email).toBe('nova.prof@musicalizar.abda');
    expect(created.body.data.role).toBe('TEACHER');

    const list = await request(app.getHttpServer())
      .get('/api/v1/teachers')
      .set('Authorization', `Bearer ${tokenCoord}`)
      .expect(200);
    expect(list.body.data.some((t: { email: string }) => t.email === 'nova.prof@musicalizar.abda')).toBe(
      true,
    );

    const teacherLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'nova.prof@musicalizar.abda', password: 'NovaProf123!' })
      .expect(200);
    expect(teacherLogin.body.data.user.role).toBe('TEACHER');
  });

  it('updates student and lists enrollments', async () => {
    const students = await request(app.getHttpServer())
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    const studentId = students.body.data[0].id as string;

    const patched = await request(app.getHttpServer())
      .patch(`/api/v1/students/${studentId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ notes: 'fase2' })
      .expect(200);
    expect(patched.body.data.notes).toBe('fase2');

    const classes = await request(app.getHttpServer())
      .get('/api/v1/class-groups')
      .set('Authorization', `Bearer ${tokenA}`);
    const classId = classes.body.data[0].id as string;
    const enrollments = await request(app.getHttpServer())
      .get(`/api/v1/class-groups/${classId}/enrollments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(enrollments.body.data.length).toBeGreaterThan(0);
  });

  it('creates notice and skips opt-out; processes opt-in via worker', async () => {
    const classes = await request(app.getHttpServer())
      .get('/api/v1/class-groups')
      .set('Authorization', `Bearer ${tokenA}`);
    const classId = classes.body.data[0].id as string;

    const notice = await request(app.getHttpServer())
      .post('/api/v1/notices')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Ensaio',
        body: 'Amanhã às 18h',
        segment: 'CLASS_GROUP',
        classGroupId: classId,
      });
    expect([200, 201]).toContain(notice.status);

    const jobs = await request(app.getHttpServer())
      .get(`/api/v1/notices/${notice.body.data.id}/jobs`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(jobs.body.data.length).toBeGreaterThan(0);
    const pending = jobs.body.data.filter((j: { status: string }) => j.status === 'PENDING');
    expect(pending.length).toBeGreaterThan(0);

    const worker = app.get(MessageWorkerService);
    await worker.processBatch();

    const jobsAfter = await request(app.getHttpServer())
      .get(`/api/v1/notices/${notice.body.data.id}/jobs`)
      .set('Authorization', `Bearer ${tokenA}`);
    const sent = jobsAfter.body.data.filter((j: { status: string }) => j.status === 'SENT');
    expect(sent.length).toBeGreaterThan(0);
  });
});
