import { PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const IDS = {
  coordinator: '11111111-1111-4111-8111-111111111111',
  teacherA: '22222222-2222-4222-8222-222222222222',
  teacherB: '33333333-3333-4333-8333-333333333333',
  analyst: '99999999-9999-4999-8999-999999999999',
  studentA: '44444444-4444-4444-8444-444444444444',
  studentB: '55555555-5555-4555-8555-555555555555',
  classA: '66666666-6666-4666-8666-666666666666',
  classB: '77777777-7777-4777-8777-777777777777',
  assessmentA: '88888888-8888-4888-8888-888888888888',
};

async function upsertUser(opts: {
  id: string;
  email: string;
  role: Role;
  displayName: string;
  password: string;
}) {
  const passwordHash = await argon2.hash(opts.password);
  return prisma.user.upsert({
    where: { email: opts.email },
    update: {
      passwordHash,
      role: opts.role,
      displayName: opts.displayName,
      isActive: true,
    },
    create: {
      id: opts.id,
      email: opts.email,
      passwordHash,
      role: opts.role,
      displayName: opts.displayName,
    },
  });
}

async function main() {
  const coordinator = await upsertUser({
    id: IDS.coordinator,
    email: 'coord@musicalizar.abda',
    role: Role.COORDINATOR,
    displayName: 'Coordenação Abda',
    password: 'Coord123!',
  });

  const teacherA = await upsertUser({
    id: IDS.teacherA,
    email: 'teacher.a@musicalizar.abda',
    role: Role.TEACHER,
    displayName: 'Professora Ana',
    password: 'TeacherA123!',
  });

  const teacherB = await upsertUser({
    id: IDS.teacherB,
    email: 'teacher.b@musicalizar.abda',
    role: Role.TEACHER,
    displayName: 'Professor Bruno',
    password: 'TeacherB123!',
  });

  const analyst = await upsertUser({
    id: IDS.analyst,
    email: 'analista@musicalizar.abda',
    role: Role.SYSTEM_ANALYST,
    displayName: 'Analista de Sistemas',
    password: 'Analyst123!',
  });

  await prisma.teacher.upsert({
    where: { id: teacherA.id },
    update: {
      cpf: '52998224725',
      phoneE164: '+5511990000001',
      cep: '01310100',
      addressStreet: 'Avenida Paulista',
      addressNumber: '1000',
      addressNeighborhood: 'Bela Vista',
      addressCity: 'São Paulo',
      addressUf: 'SP',
    },
    create: {
      id: teacherA.id,
      cpf: '52998224725',
      phoneE164: '+5511990000001',
      cep: '01310100',
      addressStreet: 'Avenida Paulista',
      addressNumber: '1000',
      addressNeighborhood: 'Bela Vista',
      addressCity: 'São Paulo',
      addressUf: 'SP',
    },
  });
  await prisma.teacher.upsert({
    where: { id: teacherB.id },
    update: {
      cpf: '71428793860',
      phoneE164: '+5511990000002',
      cep: '22041080',
      addressStreet: 'Avenida Atlântica',
      addressNumber: '200',
      addressNeighborhood: 'Copacabana',
      addressCity: 'Rio de Janeiro',
      addressUf: 'RJ',
    },
    create: {
      id: teacherB.id,
      cpf: '71428793860',
      phoneE164: '+5511990000002',
      cep: '22041080',
      addressStreet: 'Avenida Atlântica',
      addressNumber: '200',
      addressNeighborhood: 'Copacabana',
      addressCity: 'Rio de Janeiro',
      addressUf: 'RJ',
    },
  });

  // Coordenador e Analista também podem ser professores (perfil docente ortogonal).
  await prisma.teacher.upsert({
    where: { id: coordinator.id },
    update: {
      cpf: '11144477735',
      phoneE164: '+5511990000010',
    },
    create: {
      id: coordinator.id,
      cpf: '11144477735',
      phoneE164: '+5511990000010',
    },
  });
  await prisma.teacher.upsert({
    where: { id: analyst.id },
    update: {
      cpf: '86288366757',
      phoneE164: '+5511990000011',
    },
    create: {
      id: analyst.id,
      cpf: '86288366757',
      phoneE164: '+5511990000011',
    },
  });

  await prisma.student.upsert({
    where: { id: IDS.studentA },
    update: {
      cpf: '39053344705',
      email: 'aluno.ana@email.com',
      birthDate: new Date('2012-05-10'),
      phoneE164: '+5511991111111',
      guardianName: 'Maria Silva',
      guardianCpf: '11144477735',
      guardianPhoneE164: '+5511991111112',
      cep: '01310100',
      addressStreet: 'Rua Augusta',
      addressNumber: '50',
      addressNeighborhood: 'Consolação',
      addressCity: 'São Paulo',
      addressUf: 'SP',
    },
    create: {
      id: IDS.studentA,
      fullName: 'Aluno da Ana',
      cpf: '39053344705',
      email: 'aluno.ana@email.com',
      birthDate: new Date('2012-05-10'),
      phoneE164: '+5511991111111',
      guardianName: 'Maria Silva',
      guardianCpf: '11144477735',
      guardianPhoneE164: '+5511991111112',
      cep: '01310100',
      addressStreet: 'Rua Augusta',
      addressNumber: '50',
      addressNeighborhood: 'Consolação',
      addressCity: 'São Paulo',
      addressUf: 'SP',
      whatsappOptIn: true,
      createdByUserId: teacherA.id,
    },
  });

  await prisma.student.upsert({
    where: { id: IDS.studentB },
    update: {
      cpf: '15350946056',
      phoneE164: '+5511992222222',
      birthDate: new Date('2000-01-15'),
      cep: '22041080',
      addressStreet: 'Rua Barata Ribeiro',
      addressNumber: '100',
      addressNeighborhood: 'Copacabana',
      addressCity: 'Rio de Janeiro',
      addressUf: 'RJ',
    },
    create: {
      id: IDS.studentB,
      fullName: 'Aluno do Bruno',
      cpf: '15350946056',
      birthDate: new Date('2000-01-15'),
      phoneE164: '+5511992222222',
      cep: '22041080',
      addressStreet: 'Rua Barata Ribeiro',
      addressNumber: '100',
      addressNeighborhood: 'Copacabana',
      addressCity: 'Rio de Janeiro',
      addressUf: 'RJ',
      whatsappOptIn: false,
      createdByUserId: teacherB.id,
    },
  });

  await prisma.classGroup.upsert({
    where: { id: IDS.classA },
    update: {},
    create: {
      id: IDS.classA,
      name: 'Violão Ana',
      teacherId: teacherA.id,
      instrumentOrSubject: 'Violão',
      createdByUserId: teacherA.id,
    },
  });

  await prisma.classGroup.upsert({
    where: { id: IDS.classB },
    update: {},
    create: {
      id: IDS.classB,
      name: 'Teclado Bruno',
      teacherId: teacherB.id,
      instrumentOrSubject: 'Teclado',
      createdByUserId: teacherB.id,
    },
  });

  const enrollmentA = await prisma.enrollment.findFirst({
    where: {
      classGroupId: IDS.classA,
      studentId: IDS.studentA,
      status: 'ACTIVE',
    },
  });
  if (!enrollmentA) {
    await prisma.enrollment.create({
      data: {
        classGroupId: IDS.classA,
        studentId: IDS.studentA,
        status: 'ACTIVE',
        enrolledAt: new Date('2026-03-01'),
      },
    });
  }

  const enrollmentB = await prisma.enrollment.findFirst({
    where: {
      classGroupId: IDS.classB,
      studentId: IDS.studentB,
      status: 'ACTIVE',
    },
  });
  if (!enrollmentB) {
    await prisma.enrollment.create({
      data: {
        classGroupId: IDS.classB,
        studentId: IDS.studentB,
        status: 'ACTIVE',
        enrolledAt: new Date('2026-03-01'),
      },
    });
  }

  await prisma.assessment.upsert({
    where: { id: IDS.assessmentA },
    update: {},
    create: {
      id: IDS.assessmentA,
      studentId: IDS.studentA,
      teacherId: teacherA.id,
      classGroupId: IDS.classA,
      assessedAt: new Date('2026-03-02'),
      score: 8.5,
      rubricLabel: 'Ritmo',
      comment: 'Bom progresso',
    },
  });

  await prisma.auditLog.create({
    data: {
      actorUserId: coordinator.id,
      action: 'seed.completed',
      entityType: 'system',
      meta: {
        teachers: [teacherA.email, teacherB.email],
        analyst: analyst.email,
        roles: ['COORDINATOR', 'TEACHER', 'SYSTEM_ANALYST'],
      },
    },
  });

  console.log('Seed OK — RBAC fixtures ready (coord / teacher / analyst)');
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

export { IDS };
