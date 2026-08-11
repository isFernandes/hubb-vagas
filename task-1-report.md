# Task 1 Report: Event Publisher & Trigger

## What Was Implemented
- Updated `UsersService` to inject `PrismaService` and `@Inject('RMQ_CLIENT') ClientProxy`.
- Implemented `requestAccountDeletion(userId: string)` in `UsersService` to:
  1. Update the account status in Prisma to `'SUSPENDED'`.
  2. Emit the `user_deletion_requested` event via RabbitMQ (`RMQ_CLIENT`) with payload `{ userId }`.
- Updated `UsersModule` to import `MessagingModule` so `RMQ_CLIENT` is registered via NestJS dependency injection.
- Added `DELETE /users/profile` endpoint (`@Delete('profile')`) to `UsersController` guarded by `JwtAuthGuard` and `RolesGuard(Role.User)` which delegates to `UsersService.requestAccountDeletion(req.user.id)`.

## What Was Tested & Test Results
- Unit tests for `UsersService.requestAccountDeletion`:
  - Verified account status update to `'SUSPENDED'`.
  - Verified emitting `'user_deletion_requested'` event with `{ userId }`.
- Unit tests for `UsersController.requestAccountDeletion`:
  - Verified controller route delegates `req.user.id` to `UsersService.requestAccountDeletion`.
- Full API suite test run:
  - 21 test files passed (50 tests total, 0 failures).

## TDD Evidence

### RED
**Command:** `npx vitest run src/users/users.service.spec.ts`
**Failing Output:**
```
 ❯ src/users/users.service.spec.ts (2 tests | 1 failed) 11ms
     ✓ should be defined 7ms
       × should update account status to SUSPENDED and emit user_deletion_requested event 3ms

FAIL  src/users/users.service.spec.ts > UsersService > requestAccountDeletion > should update account status to SUSPENDED and emit user_deletion_requested event
TypeError: service.requestAccountDeletion is not a function
```
**Why Expected:** `requestAccountDeletion` method was not yet implemented on `UsersService`.

### GREEN
**Command:** `npx vitest run src/users/users.service.spec.ts src/users/users.controller.spec.ts`
**Passing Output:**
```
 RUN  v4.1.10 C:/Users/User/Desktop/projects/hubb-vagas/.worktrees/feat-lgpd-deletion/apps/api

 ✓ src/users/users.service.spec.ts (2 tests) 10ms
 ✓ src/users/users.controller.spec.ts (2 tests) 11ms

 Test Files  2 passed (2)
      Tests  4 passed (4)
```

## Files Changed
- `apps/api/src/users/users.service.ts`
- `apps/api/src/users/users.service.spec.ts`
- `apps/api/src/users/users.module.ts`
- `apps/api/src/users/users.controller.ts`
- `apps/api/src/users/users.controller.spec.ts`

## Self-Review Findings
- **Completeness:** Fully implemented requirements specified in Task 1 brief.
- **Quality:** Clean NestJS architecture adhering to codebase conventions.
- **Discipline:** Followed TDD and avoided overbuilding.
- **Testing:** 50/50 tests passing in full API test suite.

## Issues or Concerns
- None.

## Refactoring & Fixes (Post-Review)
### What Was Fixed
1. **Refactored Repository Pattern:** In `UsersService`, updated `requestAccountDeletion` to use `AccountsRepository` instead of directly calling `PrismaService`. Updated `UsersModule` to provide `AccountsRepository`.
2. **Added Error Handling:** Added a try/catch block around the database update and event emission in `requestAccountDeletion`. If it fails, it logs the error and throws an `InternalServerErrorException`.

### What Was Tested
- **Command:** `npx vitest run src/users/users.service.spec.ts`
- **Output:**
```
 ✓ src/users/users.service.spec.ts (3 tests) 17ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
```
- The test suite confirmed that:
  - Account status updates use the `AccountsRepository` correctly.
  - Exceptions are properly thrown and caught when the repository update fails.
