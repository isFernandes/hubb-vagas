import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';
import {
  AccountStatus,
  ApplicationStatus,
  JobStatus,
  PrismaClient,
  ReportStatus,
  ReportType,
  ReviewDirection,
  Role,
  TransactionStatus,
} from './generated/client';

const adapter = new PrismaPg({
  connectionString:
    process.env.DATABASE_URL ||
    'postgresql://postgres:root@localhost:5432/hubb_vagas?schema=public',
});

const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Iniciando seed da base de dados...');

  const existingConfig = await prisma.globalConfig.findFirst();
  if (!existingConfig) {
    await prisma.globalConfig.create({
      data: {
        platformFeePercentage: 10.0,
        minimumJobPriceCents: 5000,
      },
    });
  }

  const adminPassword = await bcrypt.hash('Admin@123', 10);
  const companyPassword = await bcrypt.hash('Empresa@123', 10);
  const userPassword = await bcrypt.hash('User@123', 10);

  // 1. Admin
  const adminAccount = await prisma.account.upsert({
    where: { email: 'admin@hubbvagas.com' },
    update: {},
    create: {
      email: 'admin@hubbvagas.com',
      password: adminPassword,
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
      adminProfile: {
        create: { name: 'Admin Hubb' },
      },
    },
  });

  // 2. Companies
  const companiesData = [
    {
      email: 'empresa@acme.com',
      name: 'Acme Eventos & Buffets',
      cnpj: '11222333000181',
      contact: '(11) 99999-1111',
      averageRating: 4.8,
      reviewCount: 12,
    },
    {
      email: 'rh@techstaff.com',
      name: 'TechStaff Soluções',
      cnpj: '22333444000192',
      contact: '(11) 98888-2222',
      averageRating: 4.5,
      reviewCount: 8,
    },
    {
      email: 'contato@logfast.com',
      name: 'LogFast Entregas',
      cnpj: '33444555000103',
      contact: '(11) 97777-3333',
      averageRating: 4.2,
      reviewCount: 5,
    },
  ];

  const companies: Array<{ id: string; account_id: string; name: string }> = [];
  for (const c of companiesData) {
    const acc = await prisma.account.upsert({
      where: { email: c.email },
      update: {},
      create: {
        email: c.email,
        password: companyPassword,
        role: Role.COMPANY,
        status: AccountStatus.ACTIVE,
        company: {
          create: {
            name: c.name,
            cnpj: c.cnpj,
            contact: c.contact,
            averageRating: c.averageRating,
            reviewCount: c.reviewCount,
          },
        },
      },
      include: { company: true },
    });
    if (acc.company) {
      companies.push({
        id: acc.company.id,
        account_id: acc.id,
        name: acc.company.name,
      });
    }
  }

  // 3. Users (Candidatos)
  const usersData = [
    {
      email: 'candidato@hubbvagas.com',
      name: 'Lucas Silva',
      cpf: '11122233344',
      bio: 'Garçom e bartender com 4 anos de experiência em eventos corporativos.',
      latitude: -23.5505,
      longitude: -46.6333,
      averageRating: 4.9,
      reviewCount: 10,
    },
    {
      email: 'maria@hubbvagas.com',
      name: 'Maria Oliveira',
      cpf: '22233344455',
      bio: 'Recepcionista bilíngue para feiras, congressos e eventos.',
      latitude: -23.5614,
      longitude: -46.6559,
      averageRating: 4.7,
      reviewCount: 7,
    },
    {
      email: 'joao@hubbvagas.com',
      name: 'João Santos',
      cpf: '33344455566',
      bio: 'Auxiliar de logística e carga/descarga.',
      latitude: -23.5489,
      longitude: -46.6388,
      averageRating: 4.4,
      reviewCount: 4,
    },
    {
      email: 'ana@hubbvagas.com',
      name: 'Ana Costa',
      cpf: '44455566677',
      bio: 'Promotora de vendas e atendimento ao público.',
      latitude: -23.5678,
      longitude: -46.6481,
      averageRating: 4.6,
      reviewCount: 6,
    },
    {
      email: 'pedro@hubbvagas.com',
      name: 'Pedro Almeida',
      cpf: '55566677788',
      bio: 'Técnico de som e iluminação para eventos.',
      latitude: -23.5329,
      longitude: -46.6395,
      averageRating: 4.8,
      reviewCount: 9,
    },
  ];

  const users: Array<{ id: string; account_id: string; name: string }> = [];
  for (const u of usersData) {
    const acc = await prisma.account.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        password: userPassword,
        role: Role.USER,
        status: AccountStatus.ACTIVE,
        user: {
          create: {
            name: u.name,
            cpf: u.cpf,
            bio: u.bio,
            latitude: u.latitude,
            longitude: u.longitude,
            averageRating: u.averageRating,
            reviewCount: u.reviewCount,
          },
        },
      },
      include: { user: true },
    });
    if (acc.user) {
      users.push({ id: acc.user.id, account_id: acc.id, name: acc.user.name });
    }
  }

  // Evita duplicar vagas se o seed já foi executado
  const existingJobsCount = await prisma.job.count();
  if (existingJobsCount > 0) {
    console.log(
      `✅ Base já possui ${existingJobsCount} vaga(s). Contas verificadas/atualizadas.`,
    );
    return;
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  // 4. Jobs
  const jobs = await Promise.all([
    prisma.job.create({
      data: {
        title: 'Garçom para Evento Corporativo',
        description:
          'Atendimento de coquetel e jantar para 150 convidados na região da Av. Paulista.',
        requirements: 'Experiência prévia, traje social completo (preto).',
        companyId: companies[0].id,
        location: 'São Paulo - SP (Bela Vista)',
        contractType: 'FREELANCE',
        expiresAt: new Date(now + 14 * dayMs),
        paymentAmountCents: 25000,
        positionsAvailable: 3,
        executionDate: new Date(now + 5 * dayMs),
        durationHours: 6,
        latitude: -23.5614,
        longitude: -46.6559,
        status: JobStatus.PUBLISHED,
        enableStandby: true,
      },
    }),
    prisma.job.create({
      data: {
        title: 'Bartender / Mixologista',
        description:
          'Preparo de drinks clássicos e autorais em festa de lançamento de produto.',
        requirements: 'Conhecimento em coquetelaria e agilidade.',
        companyId: companies[0].id,
        location: 'São Paulo - SP (Pinheiros)',
        contractType: 'FREELANCE',
        expiresAt: new Date(now + 10 * dayMs),
        paymentAmountCents: 35000,
        positionsAvailable: 2,
        executionDate: new Date(now + 7 * dayMs),
        durationHours: 8,
        latitude: -23.5672,
        longitude: -46.6928,
        status: JobStatus.PUBLISHED,
        enableStandby: false,
      },
    }),
    prisma.job.create({
      data: {
        title: 'Recepcionista Bilíngue para Feira Tech',
        description:
          'Credenciamento e recepção de palestrantes internacionais em feira de tecnologia.',
        requirements: 'Inglês avançado e boa comunicação.',
        companyId: companies[1].id,
        location: 'São Paulo - SP (Vila Olímpia)',
        contractType: 'TEMPORARY',
        expiresAt: new Date(now + 20 * dayMs),
        paymentAmountCents: 40000,
        positionsAvailable: 2,
        executionDate: new Date(now + 12 * dayMs),
        durationHours: 8,
        latitude: -23.5955,
        longitude: -46.6867,
        status: JobStatus.PUBLISHED,
        enableStandby: true,
      },
    }),
    prisma.job.create({
      data: {
        title: 'Auxiliar de Logística / Carga e Descarga',
        description:
          'Apoio na organização de estoque e carregamento de pedidos no centro de distribuição.',
        requirements: 'Disponibilidade imediata e uso de bota de segurança.',
        companyId: companies[2].id,
        location: 'São Paulo - SP (Barra Funda)',
        contractType: 'FREELANCE',
        expiresAt: new Date(now + 7 * dayMs),
        paymentAmountCents: 18000,
        positionsAvailable: 4,
        executionDate: new Date(now + 3 * dayMs),
        durationHours: 8,
        latitude: -23.5256,
        longitude: -46.6675,
        status: JobStatus.PUBLISHED,
        enableStandby: false,
      },
    }),
    prisma.job.create({
      data: {
        title: 'Técnico de Som e Iluminação (Rascunho)',
        description:
          'Montagem e operação de mesa de som digital para conferência.',
        requirements: 'Experiência com mesas Behringer/Yamaha.',
        companyId: companies[1].id,
        location: 'São Paulo - SP (Moema)',
        contractType: 'FREELANCE',
        expiresAt: new Date(now + 30 * dayMs),
        paymentAmountCents: 50000,
        positionsAvailable: 1,
        status: JobStatus.DRAFT,
      },
    }),
    prisma.job.create({
      data: {
        title: 'Promotor de Vendas - Shopping Eldorado',
        description:
          'Abordagem de clientes e demonstração de aplicativo financeiro.',
        requirements: 'Experiência com vendas e comunicação ativa.',
        companyId: companies[1].id,
        location: 'São Paulo - SP (Pinheiros)',
        contractType: 'FREELANCE',
        expiresAt: new Date(now + 5 * dayMs),
        paymentAmountCents: 22000,
        positionsAvailable: 1,
        executionDate: new Date(now - 2 * dayMs),
        durationHours: 6,
        status: JobStatus.CLOSED_HIRED,
      },
    }),
    prisma.job.create({
      data: {
        title: 'Entregador Parceiro - Zona Sul',
        description: 'Entregas rápidas de pequenos pacotes em rota fixa.',
        requirements: 'CNH A válida e baú.',
        companyId: companies[2].id,
        location: 'São Paulo - SP (Santo Amaro)',
        contractType: 'FREELANCE',
        expiresAt: new Date(now - 5 * dayMs),
        paymentAmountCents: 20000,
        positionsAvailable: 2,
        status: JobStatus.CLOSED_EXPIRED,
      },
    }),
  ]);

  // 5. Applications
  const app1 = await prisma.application.create({
    data: {
      jobId: jobs[0].id,
      userId: users[0].id,
      status: ApplicationStatus.APPLIED,
    },
  });
  await prisma.application.create({
    data: {
      jobId: jobs[0].id,
      userId: users[1].id,
      status: ApplicationStatus.SCREENING,
    },
  });
  await prisma.application.create({
    data: {
      jobId: jobs[1].id,
      userId: users[0].id,
      status: ApplicationStatus.APPLIED,
    },
  });
  await prisma.application.create({
    data: {
      jobId: jobs[2].id,
      userId: users[1].id,
      status: ApplicationStatus.APPLIED,
    },
  });
  await prisma.application.create({
    data: {
      jobId: jobs[3].id,
      userId: users[2].id,
      status: ApplicationStatus.APPLIED,
    },
  });
  const hiredApp = await prisma.application.create({
    data: {
      jobId: jobs[5].id,
      userId: users[3].id,
      status: ApplicationStatus.APPROVED,
    },
  });
  await prisma.application.create({
    data: {
      jobId: jobs[5].id,
      userId: users[4].id,
      status: ApplicationStatus.REJECTED,
    },
  });

  // 6. Transactions
  const txApproved = await prisma.transaction.create({
    data: {
      jobId: jobs[5].id,
      applicationId: hiredApp.id,
      amountCents: 22000,
      feeCents: 2200,
      status: TransactionStatus.APPROVED,
      paymentId: 'seed-mp-payment-approved-001',
    },
  });

  await prisma.transaction.create({
    data: {
      jobId: jobs[0].id,
      applicationId: app1.id,
      amountCents: 25000,
      feeCents: 2500,
      status: TransactionStatus.PENDING,
    },
  });

  // 7. Reviews
  await prisma.review.create({
    data: {
      applicationId: hiredApp.id,
      direction: ReviewDirection.COMPANY_TO_USER,
      rating: 5,
      comment: 'Excelente profissional, pontual e muito comunicativa!',
    },
  });
  await prisma.review.create({
    data: {
      applicationId: hiredApp.id,
      direction: ReviewDirection.USER_TO_COMPANY,
      rating: 5,
      comment: 'Empresa organizada, pagamento caiu certinho.',
    },
  });

  // 8. Reports (para painel Admin / Moderação)
  await prisma.report.create({
    data: {
      reporterId: users[2].account_id,
      reportedJobId: jobs[6].id,
      type: ReportType.OTHER,
      description: 'Valor da diária estava abaixo do combinado no anúncio.',
      status: ReportStatus.PENDING,
    },
  });
  await prisma.report.create({
    data: {
      reporterId: companies[2].account_id,
      reportedAccountId: users[4].account_id,
      reportedTransactionId: txApproved.id,
      type: ReportType.NO_SHOW,
      description: 'Teste de denúncia em investigação para o painel admin.',
      status: ReportStatus.INVESTIGATING,
      resolvedById: adminAccount.id,
    },
  });

  console.log('✅ Seed concluído com sucesso!');
  console.log('--------------------------------------------------');
  console.log('Admin:     admin@hubbvagas.com     / Admin@123');
  console.log('Empresa:   empresa@acme.com        / Empresa@123');
  console.log('Candidato: candidato@hubbvagas.com / User@123');
  console.log('--------------------------------------------------');
}

main()
  .catch((e) => {
    console.error('❌ Erro ao rodar seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
