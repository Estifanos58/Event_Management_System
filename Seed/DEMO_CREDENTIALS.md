# Demo Seed Accounts (Development & Test Only)

These demo accounts are created by `npm run db:seed` (`Seed/seed.ts`) **only in non-production environments** (`NODE_ENV !== "production"`).
Destructive `--reset` seeding is strictly blocked when `NODE_ENV=production`.

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| `SUPER_ADMIN` | `admin.1@event-demo.local` | `DinkineshDemo2026!` | Platform administrator (`admin.1` .. `admin.4`) |
| `ORGANIZER` | `organizer.1@event-demo.local` | `DinkineshDemo2026!` | Organization & event manager (`organizer.1` .. `organizer.12`) |
| `STAFF` | `staff.1@event-demo.local` | `DinkineshDemo2026!` | Gate & check-in staff (`staff.1` .. `staff.8`) |
| `ATTENDEE` | `attendee.1@event-demo.local` | `DinkineshDemo2026!` | Attendee account (`attendee.1` .. `attendee.28`) |

> **Override password:** Set `SEED_USER_PASSWORD` in `.env` before running `npm run db:seed` to use a custom password. All passwords are hashed via `better-auth/crypto` (`hashPassword`).
