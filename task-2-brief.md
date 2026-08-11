# Task 2: LGPD Deletion Consumer

**Goal:** Provide compliance with LGPD (Brazilian Data Protection Law) by creating an asynchronous deletion worker that anonymizes a user's personal data upon request (right to be forgotten), while preserving transaction history for accounting.

**Files:**
- Create: `apps/api/src/users/lgpd-deletion.worker.ts`
- Create: `apps/api/src/users/lgpd-deletion.worker.spec.ts`

**Interfaces:**
- Consumes: `user_deletion_requested` event.
- Produces: Anonymized database records.

- [ ] **Step 1: Implement worker logic**

Create `apps/api/src/users/lgpd-deletion.worker.ts`:
```typescript
@EventPattern('user_deletion_requested')
async handleDeletionRequest(@Payload() data: { userId: string }) {
  const { userId } = data;
  await this.prisma.user.update({
    where: { id: userId },
    data: {
      name: 'Usuário Anonimizado',
      cpf: null,
      avatarUrl: null,
      bio: null,
    }
  });
  await this.prisma.account.update({
    where: { user: { id: userId } },
    data: {
      email: `anonymous-${userId}@hubbvagas.com`,
      password: 'ANONYMIZED_PASSWORD_HASH',
      status: 'BANNED'
    }
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/users/lgpd-deletion.worker.ts
git commit -m "feat: implement background LGPD deletion worker"
```
