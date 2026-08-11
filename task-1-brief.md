# Task 1: Event Publisher & Trigger

**Goal:** Provide compliance with LGPD (Brazilian Data Protection Law) by creating an asynchronous deletion worker that anonymizes a user's personal data upon request (right to be forgotten), while preserving transaction history for accounting.
**Global Architecture:** A candidate clicks "Excluir minha conta" in their settings. The backend updates the account status to BANNED/SUSPENDED and publishes a `user_deletion_requested` event.

**Files:**
- Modify: `apps/api/src/users/users.service.ts`

**Interfaces:**
- Consumes: `DELETE /users/profile`
- Produces: Emits `user_deletion_requested` message.

- [ ] **Step 1: Write service update**

```typescript
async requestAccountDeletion(userId: string) {
  await this.prisma.account.update({
    where: { id: userId },
    data: { status: 'SUSPENDED' } // deactivate immediately
  });
  this.client.emit('user_deletion_requested', { userId });
}
```

- [ ] **Step 2: Commit**

```bash
git commit -am "feat: implement deletion request trigger and event publisher"
```
