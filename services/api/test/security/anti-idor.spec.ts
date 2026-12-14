import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from '../helpers/app';

const IDS = {
  studentA: '44444444-4444-4444-8444-444444444444',
  classA: '66666666-6666-4666-8666-666666666666',
  assessmentA: '88888888-8888-4888-8888-888888888888',
};

describe('Security anti-IDOR', () => {
  let app: INestApplication;
  let tokenB: string;

  beforeAll(async () => {
    app = await createTestApp();
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'teacher.b@musicalizar.abda', password: 'TeacherB123!' });
    expect([200, 201]).toContain(login.status);
    tokenB = login.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects invalid credentials', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'teacher.b@musicalizar.abda', password: 'wrong-password' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('teacher B cannot read student of teacher A', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/students/${IDS.studentA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(res.status).toBe(404);
  });

  it('teacher B cannot read class of teacher A', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/class-groups/${IDS.classA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(res.status).toBe(404);
  });

  it('teacher B cannot read assessment of teacher A', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/assessments/${IDS.assessmentA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(res.status).toBe(404);
  });

  it('teacher B cannot enroll into class of teacher A', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/class-groups/${IDS.classA}/enrollments`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        studentId: '55555555-5555-4555-8555-555555555555',
        enrolledAt: '2026-03-05',
      });
    expect([403, 404]).toContain(res.status);
  });

  it('rejects invalid E.164 on student create', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        fullName: 'X',
        cpf: '52998224725',
        phoneE164: '11999999999',
      });
    expect(res.status).toBe(400);
  });

  it('rejects invalid CPF on student create', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        fullName: 'Aluno Inválido',
        cpf: '11111111111',
        phoneE164: '+5511998888777',
      });
    expect(res.status).toBe(400);
  });

  it('teacher B cannot create notice for class of teacher A', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/notices')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        title: 'Hack',
        body: 'nope',
        segment: 'CLASS_GROUP',
        classGroupId: IDS.classA,
      });
    expect([403, 404]).toContain(res.status);
  });

  it('teacher cannot list or create teachers', async () => {
    const list = await request(app.getHttpServer())
      .get('/api/v1/teachers')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(list.status).toBe(403);

    const create = await request(app.getHttpServer())
      .post('/api/v1/teachers')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        email: 'intruso@musicalizar.abda',
        displayName: 'Intruso',
        password: 'SenhaForte1',
        cpf: '17903534408',
        phoneE164: '+5511997777666',
      });
    expect(create.status).toBe(403);
  });

  it('teacher cannot access users admin endpoints', async () => {
    const list = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(list.status).toBe(403);

    const create = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        email: 'hack@musicalizar.abda',
        displayName: 'Hack',
        password: 'SenhaForte1',
        role: 'SYSTEM_ANALYST',
      });
    expect(create.status).toBe(403);
  });

  it('analyst can list users and coordinator cannot', async () => {
    const analystLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'analista@musicalizar.abda', password: 'Analyst123!' });
    expect([200, 201]).toContain(analystLogin.status);
    expect(analystLogin.body.data.user.role).toBe('SYSTEM_ANALYST');
    const analystToken = analystLogin.body.data.accessToken as string;

    const analystList = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(analystList.status).toBe(200);
    expect(analystList.body.data.length).toBeGreaterThan(0);

    const coordLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'coord@musicalizar.abda', password: 'Coord123!' });
    expect([200, 201]).toContain(coordLogin.status);
    const coordToken = coordLogin.body.data.accessToken as string;

    const coordList = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${coordToken}`);
    expect(coordList.status).toBe(403);
  });
});


