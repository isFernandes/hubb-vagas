-- CreateIndex
CREATE INDEX "account_audit_logs_accountId_createdAt_idx" ON "account_audit_logs"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "accounts_role_created_at_idx" ON "accounts"("role", "created_at");

-- CreateIndex
CREATE INDEX "jobs_createdAt_idx" ON "jobs"("createdAt");

-- CreateIndex
CREATE INDEX "reports_reportedTransactionId_idx" ON "reports"("reportedTransactionId");

-- CreateIndex
CREATE INDEX "reports_reportedAccountId_type_status_idx" ON "reports"("reportedAccountId", "type", "status");

-- CreateIndex
CREATE INDEX "transactions_jobId_applicationId_status_idx" ON "transactions"("jobId", "applicationId", "status");
