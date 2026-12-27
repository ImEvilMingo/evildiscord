# EVIL discord — Security Specification

## 1. Data Invariants
1. **PII Isolation**: Real user emails are stored exclusively in `/usersPrivate/{userId}` and readable only by `request.auth.uid == userId`. `/profiles/{userId}` contains zero PII.
2. **Ownership Integrity**: Every write validates that `uid`, `authorId`, `senderId`, `ownerId`, or `createdBy` strictly equals `request.auth.uid` on create and remains immutable on update.
3. **Membership Master Gate**: Server channels, messages, reactions, and voice states require verified membership via `exists(/databases/$(database)/documents/servers/$(serverId)/members/$(request.auth.uid))`.
4. **Role Integrity**: On joining a server, a non-owner user may only create their own membership with `role == 'member'`. Only the server owner can create the initial `role == 'owner'` record.
5. **Friendship State Integrity**: Friend requests can only be created with `status == 'pending'`, `senderId == request.auth.uid`, `senderId != receiverId`, and `participants` of size 2 containing both IDs. Only the `receiverId` may transition `pending` -> `accepted` or `declined`. Terminal state `declined` cannot be updated.
6. **DM Isolation**: Only the two UIDs in `dmChannels/{dmId}.participants` may read or write the DM channel and its messages.
7. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`.
8. **Strict Key Allowlists**: Every `create` checks `hasAll` and `hasOnly`, and every `update` checks `affectedKeys().hasOnly(...)` inside named action branches wrapped by `isValid[Entity](incoming())`.
9. **Path Hardening**: All single-document path IDs are validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The Dirty Dozen Adversarial Payloads
1. **Shadow Field Injection on Profile**: `{ ...validProfile, isAdmin: true }` -> DENIED (`hasOnly`).
2. **Email Leak Attempt**: Non-owner `get /usersPrivate/otherUid` -> DENIED.
3. **Friend Request Impersonation**: Create friend request with `senderId: "victimUid"` -> DENIED (`senderId == request.auth.uid`).
4. **Self-Accept Friend Request**: Sender tries updating own friend request to `status: "accepted"` -> DENIED (only `receiverId`).
5. **Role Escalation on Server Join**: Non-owner creates `/servers/srv1/members/attacker` with `role: "owner"` -> DENIED.
6. **ID Poisoning**: Document creation with 200-char ID or invalid characters `bad/id$` -> DENIED (`isValidId`).
7. **Cross-Server Message Injection**: Non-member creates message in `/servers/srv1/channels/ch1/messages/m1` -> DENIED (Master Gate).
8. **Author Spoofing in Channel**: Member creates message with `authorId: "otherMember"` -> DENIED.
9. **Shadow Update on Message**: Author updates message adding `{ pinned: true, ghost: "x" }` -> DENIED (`hasOnly`).
10. **DM Eavesdropping**: Third party attempts `get` or `list` on `/dmChannels/a_b/messages` -> DENIED.
11. **Timestamp Forgery**: Create message with `createdAt: "2099-01-01T00:00:00Z"` -> DENIED (`createdAt == request.time`).
12. **Terminal State Bypass**: Attempt to update a `declined` friend request back to `accepted` -> DENIED.
