# Security Specification — Mi Presupuesto Mensual

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`monthConfigs`, `expenses`, `incomes`, `investments`, `creditCards`) belongs strictly to `userId` and must store `ownerId == request.auth.uid` (or `uid == request.auth.uid` for the root profile).
2. Unauthenticated requests and cross-account reads/writes/lists are denied everywhere.
3. Subcollection creations (`monthConfigs`, `expenses`, `incomes`, `investments`, `creditCards`) require the parent `/users/{userId}` document to exist.
4. `monthlyBudget` can be `0` or positive (`0 <= monthlyBudget <= 1_000_000_000`), while `expenses` and `incomes` require strictly positive `amount` (`0 < amount <= 500_000_000`).
5. `createdAt` and `ownerId`/`uid` are immutable after creation; `createdAt` and `updatedAt` must equal server `request.time`.
6. Once an `InvestmentRecord` reaches `status == 'Finalizada'`, its terminal status is locked against further mutation (only deletion is permitted if the user removes the record).
7. Every document ID matches `^[a-zA-Z0-9_\-]+$` (`size <= 128`), and every string field has bounded `.size()`.
8. `CreditCardRecord` strictly allows only `last4` (`^[0-9]{4}$`) and safe card metadata (`alias`, `bankName`, `brand`, `cardholderName`, `expiryLabel`, `creditLimit`, `currentDebt`, `cutoffDay`, `paymentDay`, `colorTheme`); shadow fields like full `cardNumber` or `cvv` are denied by `keys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: GET `/users/u1/expenses/e1` with `auth == null`.
2. **Cross-user get/list**: User `u2` reads or lists `/users/u1/expenses` or `/users/u1/creditCards`.
3. **Identity spoofing on create**: User `u1` creates `/users/u1/expenses/e1` with `ownerId: "u2"`.
4. **Shadow/Ghost field injection**: User `u1` creates `/users/u1/creditCards/c1` with extra fields `cvv: "123"` or `fullNumber: "4111..."`.
5. **ID poisoning**: User `u1` creates `/users/u1/expenses/invalid$id..` or >128-char ID.
6. **Negative or zero expense amount**: User `u1` creates or updates an expense with `amount: 0` or `amount: -5000`.
7. **Invalid expense category**: User `u1` creates an expense with `category: "Hack"` outside the 11-category allowlist.
8. **Client timestamp forgery**: User `u1` creates an expense with `createdAt: "2020-01-01"` or arbitrary `Timestamp != request.time`.
9. **Immutable ownerId/createdAt mutation on update**: User `u1` updates an expense changing `ownerId` or `createdAt`.
10. **PII leak on `/users/{userId}`**: User `u2` reads `/users/u1` containing `email`.
11. **Terminal investment state bypass**: User `u1` updates an investment whose existing `status == "Finalizada"`.
12. **Unbounded description/notes DoW payload**: User `u1` submits a 50KB `description` or `notes` string, or invalid 16-digit `last4`.
