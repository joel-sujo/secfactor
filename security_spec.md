# secfactor Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Strict Ownership**: A user profile `/users/{userId}` can only be read, created, updated, or deleted by the authenticated user where `request.auth.uid == userId`.
2. **Email Verification**: All create, update, and delete operations require `request.auth.token.email_verified == true`.
3. **Profile Master Gate**: A TOTP account under `/users/{userId}/accounts/{accountId}` cannot be created unless the parent `/users/{userId}` profile document exists.
4. **No Cross-User Listing**: Listing `/users` is strictly forbidden. Listing `/users/{userId}/accounts` enforces both `isOwner(userId)` and `resource.data.userId == request.auth.uid`.
5. **Immutable Identity & Timestamps**: `uid`, `userId`, and `createdAt` cannot change after creation. `createdAt` and `updatedAt` must equal `request.time`.
6. **Strict Schema & Bounds**: Shadow/ghost fields are blocked on create via `hasOnly` and on update via `diff().affectedKeys().hasOnly(...)`. Every string has a strict size limit, `secret` must match Base32 `^[A-Z2-7=]+$`, `algorithm` is restricted to `SHA-1 | SHA-256 | SHA-512`, `digits` to `6 | 8`, `period` to `30 | 60`, and `accentColor` to `#RRGGBB`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (User)**: Create `/users/victimUid` as `attackerUid`. -> `PERMISSION_DENIED`
2. **Email Spoofing**: Create `/users/attackerUid` with `email: "victim@gmail.com"` different from `request.auth.token.email`. -> `PERMISSION_DENIED`
3. **Unverified Email Write**: Create `/users/attackerUid/accounts/acc1` when `email_verified: false`. -> `PERMISSION_DENIED`
4. **Shadow Field Injection (Create)**: Create `/users/uid1/accounts/acc1` with extra field `isAdmin: true`. -> `PERMISSION_DENIED`
5. **Shadow Field Injection (Update)**: Update `/users/uid1/accounts/acc1` adding `role: "owner"`. -> `PERMISSION_DENIED`
6. **Cross-Tenant Account Read**: Read `/users/victimUid/accounts/acc1` as `attackerUid`. -> `PERMISSION_DENIED`
7. **Cross-Tenant Account List**: List `/users/victimUid/accounts` as `attackerUid`. -> `PERMISSION_DENIED`
8. **Global Users Scrape**: List `/users` as any signed-in user. -> `PERMISSION_DENIED`
9. **ID Poisoning**: Create `/users/uid1/accounts/invalid$id!with*spaces`. -> `PERMISSION_DENIED`
10. **Secret Format / Value Poisoning**: Update `secret` to `"not-base32!!!"` or 1MB string. -> `PERMISSION_DENIED`
11. **Invalid Algorithm / Digits**: Create account with `algorithm: "MD5"` or `digits: 4`. -> `PERMISSION_DENIED`
12. **Client Timestamp Tampering / Immutable Override**: Update `createdAt` or `userId` on an existing account, or send past `updatedAt`. -> `PERMISSION_DENIED`
