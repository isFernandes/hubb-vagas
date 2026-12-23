# Plano de Execução — Melhorias Backend & Frontend (`hubb-vagas`)

## Contexto e Regras Obrigatórias
- **Repositório:** `c:\Users\User\Desktop\projects\hubb-vagas` (`apps/api` NestJS 11 + Prisma 7 + Postgres + Redis + RabbitMQ + Vitest; `apps/web` React 19 + Vite 8 + Tailwind v4 + Vitest).
- **Escopo:** Projeto de estudo local — **não** configurar deploy de produção.
- **Restrições críticas:**
  - **Nunca** commitar `.env`, `apps/api/.env`, `apps/web/.env` ou `apps/api/src/infra/prisma/generated/`.
  - Manter `envFilePath: ['.env', '../../.env']` em `apps/api/src/app.module.ts`.
  - Ambiente Windows PowerShell 5.1: não usar `&&` ou `||` no shell (usar `;` e checar `$LASTEXITCODE`).
  - A API local roda na porta `3001` (`$env:PORT='3001'`), pois a porta `3000` pertence a outro projeto do usuário.
- **Disciplina de execução:** Complete uma onda inteira, rode os testes da onda e só avance para a próxima quando estiver tudo verde.

---

## Onda 1 — Segurança e Integridade Crítica (`apps/api`)

### 1.1 Ativar `ThrottlerGuard` globalmente
- **Arquivos:**
  - `apps/api/src/app.module.ts`
  - `apps/api/src/auth/auth.controller.ts`
  - `apps/api/src/accounts/accounts.controller.ts`
- **Mudanças:**
  - Importar `APP_GUARD` de `@nestjs/core` e `ThrottlerGuard` de `@nestjs/throttler` em `AppModule`.
  - Registrar `{ provide: APP_GUARD, useClass: ThrottlerGuard }` em `providers` (desabilitar ou aumentar limite quando `NODE_ENV === 'test'` / `process.env.VITEST` para não quebrar testes E2E).
  - Aplicar `@Throttle({ default: { ttl: 60000, limit: 10 } })` em `POST /auth/login` e `POST /accounts`.

### 1.2 Fechar IDOR e adicionar validação em `POST /payments/confirm`
- **Arquivos:**
  - `apps/api/src/payments/payments.controller.ts`
  - Novo DTO: `apps/api/src/payments/dto/confirm-payment.dto.ts`
  - `apps/api/src/payments/payments.controller.spec.ts`
- **Mudanças:**
  - Criar `ConfirmPaymentDto` (`createZodDto`) exigindo `paymentId: z.string().trim().min(1)`.
  - Em `POST /payments/confirm`: adicionar `@Roles(Role.Company, Role.Admin)` e `@UseGuards(JwtAuthGuard, RolesGuard)`.
  - Passar `req.user` para um helper ou verificar antes de processar que o `job` retornado por `paymentInfo.jobId` pertence a `req.user.profileId` (quando `req.user.role !== Role.Admin`), lançando `ForbiddenException` caso contrário.

### 1.3 Endurecer Webhook do Mercado Pago e eliminar Race Condition em `processPayment`
- **Arquivos:**
  - `apps/api/src/payments/payments.controller.ts`
  - `apps/api/src/payments/payments.controller.spec.ts`
- **Mudanças:**
  - `verifyWebhookSignature`:
    - Se `!secret && process.env.NODE_ENV === 'production'`, retornar `false` (fail-closed em prod; manter bypass apenas em dev/test local).
    - Validar frescor de `parts.ts`: rejeitar se `Math.abs(Date.now() / 1000 - Number(parts.ts)) > 300` (5 minutos).
  - `processPayment(paymentId, actor?)`:
    - Após buscar `job`, verificar no Postgres se existe `Application` com `id: appId` e `jobId` correspondente; se não existir, logar e retornar `{ received: true }`.
    - Se `paymentInfo.amountCents > 0 && paymentInfo.amountCents < job.paymentAmountCents`, logar alerta e não aprovar.
    - Eliminar race condition envolvendo a transição para `APPROVED` em `prisma.$transaction` com `updateMany` condicional (`where: { id: pendingTx.id, status: { not: 'APPROVED' } }` ou `where: { paymentId, status: { not: 'APPROVED' } }`) — só emitir `application_approved` quando a linha efetivamente transicionar para `APPROVED` (count === 1 ou `create` bem-sucedido, tratando `P2002` como duplicado).

### 1.4 Remover vazamento de PII em `GET /reviews/*` e `GET /companies/:id`
- **Arquivos:**
  - `apps/api/src/reviews/reviews.service.ts`
  - `apps/api/src/companies/companies.controller.ts` e `companies.service.ts`
- **Mudanças:**
  - Em `ReviewsService.getUserReviews` e `getCompanyReviews`: substituir `user: true` e `company: true` por `select: { id: true, name: true, avatarUrl: true, averageRating: true, reviewCount: true }`.
  - Simplificar `getCompanyReviews` para uma única query relacional:
    `where: { direction: 'USER_TO_COMPANY', application: { job: { companyId } } }`.
  - Em `GET /companies/:id`: sanitizar resposta para não expor `account_id` e `cnpj` para usuários que não sejam o dono ou `ADMIN`.

### 1.5 Bloquear vazamento de vagas `DRAFT` entre empresas em `GET /jobs`
- **Arquivos:**
  - `apps/api/src/jobs/jobs.controller.ts`
  - `apps/api/src/jobs/jobs.controller.spec.ts`
- **Mudanças:**
  - Em `JobsController.findAll`: só permitir `status = undefined` quando `req?.user?.role === Role.Admin` OU quando `req?.user?.role === Role.Company && companyId === req.user.profileId`. Em qualquer outro caso, forçar `status = JobStatus.PUBLISHED`.

### 1.6 Impedir troca de senha sem `currentPassword` em `PATCH /accounts/:id`
- **Arquivos:**
  - `apps/api/src/accounts/accounts.controller.ts`
  - `apps/api/src/accounts/dto/update-account.dto.ts`
- **Mudanças:**
  - Se `req.user.role !== Role.Admin` e `updateAccountDto.password` vier preenchido em `PATCH /accounts/:id`, lançar `BadRequestException('Use PATCH /accounts/me/password para alterar sua senha.')` (ou remover `password` do `UpdateAccountDto` para não-admins).

### 1.7 Restringir fallback de CORS em `main.ts`
- **Arquivo:** `apps/api/src/main.ts`
- **Mudanças:**
  - Substituir `: true` por `: ['http://localhost:5173']` (e lançar erro no boot se `NODE_ENV === 'production'` e `!process.env.FRONTEND_URL`).

**Validação da Onda 1:**
```powershell
npm --workspace=api run test; npm --workspace=api run test:e2e; npx --workspace=api tsc --noEmit
```

---

## Onda 2 — Consistência Visual, Acessibilidade e UX (`apps/web`)

### 2.1 Unificar tema escuro no painel Admin
- **Arquivos:**
  - `apps/web/src/layouts/AdminLayout.tsx`
  - `apps/web/src/pages/admin/Dashboard.tsx`
  - `apps/web/src/pages/admin/Users.tsx`
  - `apps/web/src/pages/admin/Moderation.tsx`
  - `apps/web/src/pages/admin/Disputes.tsx`
  - `apps/web/src/pages/admin/Settings.tsx`
  - `apps/web/src/components/ActiveSessionsPanel.tsx`
- **Mudanças:**
  - Migrar `AdminLayout` e todas as 5 páginas Admin de `bg-gray-100`/`bg-white`/`text-gray-900`/`bg-blue-600` para o padrão dark do app:
    - Fundo raiz: `bg-slate-950 text-slate-100`
    - Cards/tabelas/modais: `bg-slate-900 border border-slate-800`
    - Inputs/selects/textareas: `bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500`
    - Ação primária: `bg-indigo-600 hover:bg-indigo-500 text-white`
    - Remover a prop `light` de `ActiveSessionsPanel.tsx` e de `admin/Settings.tsx`.

### 2.2 Criar `ConfirmDialog` e migrar todos os modais para `ui/dialog.tsx`
- **Arquivos:**
  - Novo: `apps/web/src/components/ConfirmDialog.tsx` (construído sobre `@/components/ui/dialog.tsx` com props `open`, `onOpenChange`, `title`, `description`, `confirmLabel`, `variant?: 'default' | 'destructive'`, `isLoading`, `onConfirm`).
  - Aplicar `ConfirmDialog` antes de:
    - `Reembolsar` / `Liberar Pagamento` em `apps/web/src/pages/admin/Disputes.tsx`
    - `Revogar Sessão` em `apps/web/src/pages/admin/Users.tsx` e `apps/web/src/components/ActiveSessionsPanel.tsx`
    - `Aprovar & Contratar` em `apps/web/src/pages/company/JobDetails.tsx`
  - Migrar os 7 modais manuais para `@/components/ui/dialog.tsx` (ganhando `Escape`, focus trap e ARIA automaticamente):
    - `DisputeModal.tsx`, `CheckoutModal.tsx`, `ReportModal.tsx`, `ReviewModal.tsx`, modal de detalhes em `MyApplications.tsx`, modais de status/criação/auditoria em `admin/Users.tsx`, modal de resolução em `admin/Moderation.tsx`.
  - Converter o trigger clicável de `apps/web/src/components/ui/AvatarUpload.tsx` de `<div>` para `<button type="button" aria-label="Alterar foto de perfil">`.

### 2.3 Corrigir responsividade mobile e popover cortado no Admin
- **Arquivos:**
  - `apps/web/src/pages/admin/Dashboard.tsx`: envolver a `<table>` de "Transações Recentes" em `<div className="overflow-x-auto">`.
  - `apps/web/src/pages/admin/Users.tsx`:
    - Header de busca responsivo: `flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between` e input `w-full sm:w-64`.
    - Menu de ações (`MoreVertical`): calcular posição clamped para cima quando `rect.bottom + menuHeight > window.innerHeight` (ex.: `top = Math.min(rect.bottom + 6, window.innerHeight - 160)` ou abrir para cima `rect.top - menuHeight - 6`) e fechar com `Escape`.

### 2.4 Estados de erro com Retry (`refetch`) e Skeletons de Loading
- **Arquivos:**
  - Novo: `apps/web/src/components/QueryErrorState.tsx` (card de erro amigável com botão `"Tentar novamente"` chamando `onRetry`).
  - Novo: `apps/web/src/components/Skeletons.tsx` (`CardGridSkeleton`, `TableSkeleton`, `DetailSkeleton`).
  - Aplicar `isError` + `refetch` e skeletons em:
    - `company/Dashboard.tsx`, `company/JobDetails.tsx`, `company/Settings.tsx`
    - `candidate/JobsList.tsx`, `candidate/JobDetailsCandidate.tsx`, `candidate/MyApplications.tsx`, `candidate/Settings.tsx`
    - `admin/Dashboard.tsx`, `admin/Users.tsx`, `admin/Moderation.tsx`, `admin/Disputes.tsx`, `admin/Settings.tsx`
    - `ActiveSessionsPanel.tsx`.

### 2.5 Centralizar traduções de Enums (PT-BR) e Formatadores
- **Arquivos:**
  - Novo: `apps/web/src/lib/status.ts` (labels PT-BR + classes de badge para `JobStatus`, `ApplicationStatus`, `AccountStatus`, `Role`, `TransactionStatus`, `ReportStatus`, `ReportType`).
  - Novo: `apps/web/src/lib/formatters.ts` (`formatCurrency(cents)`, `formatDate(date)`, `formatDateTime(date)` sempre com `'pt-BR'`, `maskCpf`, `maskCnpj`).
  - Substituir todos os enums crus em inglês e formatadores duplicados em `company/Dashboard.tsx`, `company/JobDetails.tsx`, `candidate/JobsList.tsx`, `candidate/JobDetailsCandidate.tsx`, `candidate/MyApplications.tsx`, `admin/Dashboard.tsx`, `admin/Users.tsx`, `admin/Moderation.tsx`, `admin/Disputes.tsx`.

### 2.6 Corrigir fluxos de UX, Formulários e Cache
- **Arquivos:**
  - `apps/web/src/pages/Home.tsx`: se o usuário estiver autenticado (`useAuth()`), exibir CTA/botão `"Ir para meu painel"` apontando para `/admin`, `/dashboard` ou `/jobs` conforme o `role`.
  - `apps/web/src/pages/company/Dashboard.tsx`: dar `await api.post('/payments/confirm', ...)` antes de exibir o toast de sucesso; em caso de erro, mostrar `toast.error(...)` em vez de `.catch(() => {})`.
  - `apps/web/src/components/ReportModal.tsx` e `ReviewModal.tsx`: substituir `queryClient.invalidateQueries()` global por chaves específicas (`['job-details']`, `['job-details-public']`, `['my-applications']`, `['admin-reports']`).
  - Formulários: associar `<Label htmlFor>` + `id` em todas as telas de Settings/Modais/EditJob; alinhar `minLength={8}` de senha em `company/Settings.tsx`, `candidate/Settings.tsx` e `admin/Users.tsx`; aplicar `maskCpf`/`maskCnpj` em Settings; adicionar debounce (300ms) na busca de `admin/Users.tsx` e `locationFilter` de `candidate/JobsList.tsx`; adicionar filtro de status em `company/Dashboard.tsx` e `candidate/MyApplications.tsx`.

**Validação da Onda 2:**
```powershell
npm --workspace=web run test; npm --workspace=web run lint; npm --workspace=web run build
```

---

## Onda 3 — Concorrência, Resiliência Distribuída e Banco de Dados (`apps/api`)

### 3.1 Proteger `JobExpirationWorker` contra concorrência multi-instância
- **Arquivo:** `apps/api/src/jobs/job-expiration.worker.ts`
- **Mudanças:**
  - Injetar `LockService` e adquirir lock `cron:expire-jobs` (TTL ~60s) no início do cron, liberando no `finally`.
  - Adicionar `take: 100` no `findMany`.
  - Usar `tx.job.updateMany({ where: { id: job.id, status: JobStatus.PUBLISHED }, data: { status: JobStatus.CLOSED_EXPIRED } })` e só gravar `jobStatusHistory` + emitir `job_closed` se `updated.count === 1`.

### 3.2 Corrigir hot-loop e conflito pós-pagamento no `JobClosureWorker`
- **Arquivo:** `apps/api/src/jobs/job-closure.worker.ts`
- **Mudanças:**
  - Na contenção de lock (`!lockToken`): aguardar breve backoff com jitter (ex.: `500–1000ms`) e checar contador de tentativas (header `x-retry-count` ou limite interno) antes de `nackMessage(context, true)` — ao exceder limite (ex.: 5), enviar para DLQ (`nackMessage(context, false)`).
  - Quando a candidatura for rejeitada por conflito de agenda pós-pagamento: marcar a `Transaction` aprovada dessa candidatura como `DISPUTED` (ou acionar estorno se aplicável) e emitir evento de notificação para a empresa informando o conflito.

### 3.3 Corrigir `StandbyPromotionService`
- **Arquivo:** `apps/api/src/applications/standby-promotion.service.ts`
- **Mudanças:**
  - Filtrar `user: { account: { status: 'ACTIVE' } }` diretamente na query `findFirst` e **remover** o fallback inseguro que promovia usuários `BANNED`/`SUSPENDED`.
  - Adquirir `job-lock:${jobId}` via `LockService` antes de reabrir a vaga / promover standby, liberando no `finally`.

### 3.4 Máquina de estados de `JobStatus` e `$transaction` em operações multi-passo
- **Arquivos:**
  - `apps/api/src/jobs/jobs.service.ts`
  - `apps/api/src/applications/applications.service.ts`
  - `apps/api/src/reviews/reviews.service.ts`
- **Mudanças:**
  - Em `JobsService.update`: quando `!isAdmin` e `updateJobDto.status` estiver presente, permitir apenas transições `DRAFT <-> PUBLISHED` (rejeitar `CLOSED_HIRED` e reabertura de vagas `CLOSED_*` com `BadRequestException`).
  - Envolver `job` + `jobStatusHistory` (`create` e `update`), `cancelApplication` (penalidade + recálculo de rating + update para `CANCELLED`) e `submitReview` (create + aggregate + update rating) em `prisma.$transaction`.

### 3.5 Normalizar CPF/CNPJ + DTOs Zod + Limites de Paginação
- **Arquivos:**
  - `apps/api/src/accounts/dto/create-account.dto.ts`, `apps/api/src/users/dto/update-user.dto.ts`, `apps/api/src/companies/dto/update-company.dto.ts`: adicionar `.transform((v) => v.replace(/\D/g, ''))` em `cpf` e `cnpj`.
  - Criar DTOs Zod (`createZodDto`) para:
    - `AdminController` (`updateUserStatus`, `resolveReport`, `updateSettings` com `0 <= platformFeePercentage <= 100` e `minimumJobPriceCents >= 0`, `createAdmin`, `updateProfile`).
    - `DisputesController` (`createDispute`, `resolveDispute` + validação de enum `TransactionStatus` no query).
    - `ReviewsController` (`submitReview` com `comment: z.string().max(1000).optional()`).
  - Clampar paginação (`page = Math.max(1, Number(page) || 1)`, `limit = Math.min(100, Math.max(1, Number(limit) || 20))`) em `AdminService.getUsers`, `getReports`, `DisputesService.getDisputes` e adicionar paginação opcional (`page`/`limit`, default seguro) nos `findMany` sem limite (`GET /jobs`, `GET /applications/me`, `GET /reviews/*`, `GET /accounts`, `GET /users`, `GET /companies`).

### 3.6 Índices no Postgres (`schema.prisma` + Migration)
- **Arquivo:** `apps/api/src/infra/prisma/schema.prisma`
- **Índices a adicionar:**
  - `Account`: `@@index([role, created_at])`
  - `Job`: `@@index([createdAt])`
  - `AccountAuditLog`: `@@index([accountId, createdAt])`
  - `Report`: `@@index([reportedTransactionId])` e `@@index([reportedAccountId, type, status])`
  - `Transaction`: `@@index([jobId, applicationId, status])`
- **Migration:** rodar `npm --workspace=api run migrate:dev -- --name add_performance_indexes` (com o Postgres Docker rodando).

**Validação da Onda 3:**
```powershell
npm --workspace=api run test; npm --workspace=api run test:e2e; npx --workspace=api tsc --noEmit
```

---

## Onda 4 — Refatoração, Observabilidade e Limpeza (Backend + Frontend)

### 4.1 Backend Cleanup & Observabilidade (`apps/api`)
- **Extrair `SessionStoreService`** em `apps/api/src/infra/redis/session-store.service.ts` (exportado pelo `RedisModule`) com `revokeAllByAccountId(accountId)` e substituir o `SCAN` + `DEL` duplicado em: `auth.service.ts`, `sessions.controller.ts`, `admin.service.ts`, `users.service.ts`, `lgpd-deletion.worker.ts`.
- **Remover evento morto** `review_created` em `apps/api/src/admin/admin.service.ts`.
- **Padronizar validação Zod:** migrar DTOs restantes para `createZodDto` (usando o `ZodValidationPipe` global do `nestjs-zod` em `main.ts`) e remover `apps/api/src/infra/pipes/zod-validation.pipe.ts`.
- **Observabilidade & Health:**
  - Em `apps/api/src/app.controller.ts`: fazer `GET /health` checar Postgres (`SELECT 1`) e Redis (`PING`), retornando `503` se algum falhar.
  - Substituir todos os `console.error(...)` em `jobs.service.ts` e `applications.service.ts` por `this.logger.error(...)` (`Logger` do NestJS) para integração com `JsonLoggerService` e NestJS Observe.
  - Em `AdminService.getDashboardMetrics`: consolidar as 14 queries `count()` em `groupBy` / queries agrupadas e não engolir erros silenciosamente retornando zeros.
- **Extrair `CnpjValidationService`** de `AccountsController.create` e substituir `any` nos repositórios Prisma por tipos gerados em `src/infra/prisma/generated/client`.

### 4.2 Frontend Cleanup & Refatoração (`apps/web`)
- Extrair `AppShellLayout.tsx` compartilhado entre `CandidateLayout`, `CompanyLayout` e `AdminLayout` (com fechamento de drawer mobile via `Escape`) e remover links mortos `role === 'ADMIN'` de `CandidateLayout` e `CompanyLayout`.
- Extrair `ChangePasswordForm.tsx` compartilhado entre `company/Settings.tsx` e `candidate/Settings.tsx`.
- Remover props não usadas (`preferenceId`, `publicKey`) em `CheckoutModal.tsx` e chamadas em `company/JobDetails.tsx`.
- Remover dependências não utilizadas em `apps/web/package.json`: `@mercadopago/sdk-react` e `next-themes` (ajustar `components/ui/sonner.tsx` para não importar `next-themes`).
- Polish: corrigir `text-md` → `text-base` em `company/JobDetails.tsx`, adicionar `aria-label` em `<input type="range">` (`JobsList.tsx`) e `<select>` de filtros (`Moderation.tsx`, `Disputes.tsx`), exibir `"Página X de Y (N itens)"` nas paginações de `Users.tsx` e `Moderation.tsx`, reutilizar `getApiErrorMessage` em `NewJob.tsx` e `DisputeModal.tsx`, e tipar os principais `any` das páginas.

---

## Armadilhas Conhecidas (Pitfalls)
1. **`ThrottlerGuard` em testes E2E:** ao registrar `ThrottlerGuard` como `APP_GUARD`, garanta que em `NODE_ENV === 'test'` / `process.env.VITEST` o limite seja alto (ou `skipIf: () => Boolean(process.env.VITEST)`), senão testes E2E sequenciais recebem `429`.
2. **`payments.controller.spec.ts`:** os mocks unitários do Prisma podem não definir `$transaction` ou `application.findFirst` — atualize os mocks do spec junto com as mudanças no controller.
3. **Tailwind v4:** não usar `bg-opacity-*`, `text-opacity-*` ou `ring-opacity-*` (removidos no v4); sempre usar sintaxe de opacidade `bg-black/50`, `bg-slate-900/80`.
4. **Prisma 7 (`@prisma/adapter-pg`):** após alterar `schema.prisma`, rodar `migrate:dev` dentro do workspace `api` para regenerar o client em `src/infra/prisma/generated/`.
5. **Segurança no Git:** antes de qualquer commit, rodar `git status` e conferir que nenhum `.env` ou arquivo em `generated/` está staged.

---

## Verificação Final (Checklist Obrigatório)
```powershell
npm --workspace=api run test
npm --workspace=api run test:e2e
npx --workspace=api tsc --noEmit
npm --workspace=web run test
npm --workspace=web run lint
npm --workspace=web run build
git status
```
Todos os comandos devem finalizar com exit code `0` e `0` erros/warnings de lint.
