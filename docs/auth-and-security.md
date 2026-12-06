# Authentication, Authorization, Security & Compliance

Dinkinesh combines **Better Auth** session management, **scope-aware RBAC** (`RoleBinding`), **Redis-backed rate limiting & webhook replay protection**, **immutable audit logging**, **moderation bans/appeals**, and **GDPR-aligned compliance workflows**.

---

## 1. Authentication & Role/Scope Authorization Sequence

```mermaid
sequenceDiagram
    actor User
    participant Proxy as src/proxy.ts
    participant Handler as Route Handler / Server Page
    participant Auth as Better Auth (src/core/auth)
    participant SessionMod as session.ts (resolveActiveContext)
    participant Guard as identity/guards.ts
    participant DB as PostgreSQL (RoleBinding, Org)
    participant Audit as core/audit/audit.ts

    User->>Proxy: Request (/organizer/* or /api/events/*)
    Proxy->>Proxy: Inject x-correlation-id & x-trace-id
    Proxy->>Auth: auth.api.getSession(headers)
    alt No active session
        Proxy-->>User: 401 JSON (API) or Redirect /login (Page)
    else Active session
        Proxy->>Handler: Forward request with trace headers
        Handler->>Guard: requirePermission({ permission, highRisk? })
        Guard->>Auth: getServerSessionOrNull()
        Guard->>SessionMod: resolveActiveContext(session)
        Note right of SessionMod: Reads activeContextType & activeContextId<br/>Defaults to PERSONAL:userId
        Guard->>DB: getPermissions(userId, context)
        Note right of DB: Loads RoleBindings for PLATFORM,<br/>(context.type, context.id), and parent ORG if EVENT
        DB-->>Guard: Merged Role defaults + custom overrides
        Guard->>Audit: recordAuthorizationDecision(ALLOW/DENY)
        alt Permission missing (or highRisk without high_risk.approve)
            Guard-->>User: 403 AuthorizationError
        else Authorized
            opt Requires verified organization
                Guard->>DB: requireVerifiedOrganization(orgId)
                Note right of DB: Requires kycStatus == VERIFIED
            end
            Guard-->>Handler: Resolved Identity Context
        end
    end
```

---

## 2. Role & Permission Model

- **Roles (`Role` enum)**: `SUPER_ADMIN`, `ORGANIZER`, `STAFF`, `ATTENDEE`.
- **Scopes (`ScopeType` enum)**: `PLATFORM`, `ORGANIZATION`, `EVENT`, `PERSONAL`.
- **14 Granular Permissions (`src/domains/identity/types.ts`)**:
  - Platform / High-Risk: `platform.admin`, `high_risk.approve` (`SUPER_ADMIN` only by default)
  - Organization: `org.read`, `org.manage`, `org.verified.action`
  - Event & Ticketing: `event.read`, `event.manage`, `ticket.manage`
  - Gate Check-In: `checkin.scan`, `checkin.manual`, `checkin.metrics`, `checkin.incident`
  - Finance & Profile: `finance.manage`, `profile.manage`
- **Role Defaults**:
  - `SUPER_ADMIN`: All 14 permissions.
  - `ORGANIZER`: All except `platform.admin` and `high_risk.approve`.
  - `STAFF`: `org.read`, `event.read`, `checkin.scan`, `checkin.metrics`, `checkin.incident`, `ticket.manage`.
  - `ATTENDEE`: `event.read`, `profile.manage`.
- **Context Switching**: `Session.activeContextType` and `Session.activeContextId` persist the active workspace context across requests (`PLATFORM`, `ORGANIZATION`, `EVENT`, or `PERSONAL`).

---

## 3. Security, Audit Logs, Moderation & Compliance

- **Distributed Rate Limiting (`src/core/security/rate-limit.ts`)**:
  - Atomic Redis Lua script (`INCR` + `PTTL` + `PEXPIRE`) keyed by `rate_limit:${namespace}:${sha256(namespace:clientIp:...keyParts)}`.
  - Degrades to bounded in-memory buckets (`MAX_MEMORY_BUCKETS = 5_000`) if Redis is temporarily unreachable.
  - Returns HTTP `429` with `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`.
- **Webhook Replay Protection (`src/core/security/webhook-replay.ts`)**:
  - Optional timestamp header validation (`x-webhook-timestamp`, `x-chapa-timestamp`, `x-provider-timestamp`) against `SECURITY_WEBHOOK_MAX_CLOCK_SKEW_SECONDS` (default 300s).
  - Claims replay key in Redis (`SET ... EX 900 NX`) using SHA-256 of provider, event ID, signature, timestamp, and raw body. Duplicate deliveries return `409 WEBHOOK_REPLAY_DETECTED`.
- **Immutable Audit Trail (`AuditEvent`)**:
  - Database triggers (`AuditEvent_no_update`, `AuditEvent_no_delete`) enforce append-only immutability.
  - Records actor, action, scope, target, `oldValue`, `newValue`, and `reason`.
- **Moderation (`AbuseReport`, `RiskCase`, `ModerationBan`, `ModerationAppeal`)**:
  - Supports `GLOBAL_USER`, `GLOBAL_ORGANIZATION`, and `ORGANIZATION_USER` bans (`ACTIVE` / `LIFTED`).
  - Global organization bans automatically hide events from public discovery (`buildDiscoveryWhereClause`) and block event publishing (`transitionEventStatus`).
  - Organization-scoped user bans block ticket reservations (`createReservation`) and checkout (`createCheckoutOrder`).
  - Banned subjects can submit `ModerationAppeal` records reviewed by platform admins.
- **Privacy & Compliance (`src/domains/compliance/`)**:
  - `DataExportJob`: Asynchronous organizer/event data exports with `DATA_EXPORT_TTL_HOURS` (default 24h) and retention cleanup (`DATA_EXPORT_RETENTION_DAYS`, default 30d).
  - `PolicyAcceptance`: Versioned tracking for `TERMS_OF_SERVICE`, `PRIVACY_POLICY`, and `MARKETING_COMMUNICATIONS`.
  - `DataDeletionRequest`: User-initiated deletion requests (`REQUESTED` -> `PROCESSING` -> `COMPLETED`/`REJECTED`).
