# LibraryOS — REST API Reference

Base URL: `http://localhost:8080` (Spring Boot) or `http://localhost:3000` (live preview)  
Time Zone: `Asia/Kolkata` (IST, UTC+05:30)  
Auth Header: `Authorization: Bearer <token>` on all protected routes.

---

## Public & Authentication

| Method | Endpoint | Auth | Body / Query | Responses |
| --- | --- | --- | --- | --- |
| `GET` | `/api/public/status` | Public | — | `200` live open/closed, IST time, seat counts, exam-mode flag, banner |
| `GET` | `/api/public/hours` | Public | — | `200` weekly opening/closing hours |
| `GET` | `/api/public/holidays` | Public | — | `200` upcoming closed holiday dates |
| `POST` | `/api/auth/register` | Public | `{fullName, email, password (>=8)}` | `201` `{token, expiresAt, user}`, `400`, `409` |
| `POST` | `/api/auth/login` | Public | `{email, password}` | `200` `{token, expiresAt, user}`, `401 Invalid credentials.`, `429` (after 5 failures) |
| `POST` | `/api/auth/logout` | Auth | — | `204` |
| `GET` | `/api/auth/me` | Auth | — | `200` user profile + `activeStrikes` + `suspendedUntil` |

---

## Seats, Timeline & Smart Suggestion

| Method | Endpoint | Auth | Body / Query | Responses |
| --- | --- | --- | --- | --- |
| `GET` | `/api/seats` | Auth | `floor`, `zone`, `startTime`, `duration`, `power`, `quiet`, `favoritesOnly` | `200` list of seats with computed status (`AVAILABLE`/`PENDING`/`OCCUPIED`/`MINE`/`MAINTENANCE`) |
| `GET` | `/api/seats/{id}/timeline` | Auth | `date` (optional) | `200` hourly blocks `08:00–22:00 IST` (`FREE`/`BOOKED`/`MINE`) |
| `POST` | `/api/seats/suggest` | Auth | `{requirePower, requireQuiet, preferredFloor, durationHours}` | `200` top 5 scored seats (`0–100`) with match reasons |

---

## Reservations (IDOR-Protected)

| Method | Endpoint | Auth | Body | Responses |
| --- | --- | --- | --- | --- |
| `POST` | `/api/reservations` | Auth | `{seatId, startTime, durationHours}` | `201` booking + 6-char `checkinCode`, `400` rule violation, `403` suspended, `409` overlap/maintenance |
| `GET` | `/api/reservations/mine` | Auth | — | `200` caller's reservations |
| `POST` | `/api/reservations/{id}/check-in` | Owner | `{code}` | `200` transitions `PENDING_CHECKIN → ACTIVE`, `400`, `403` |
| `POST` | `/api/reservations/{id}/extend` | Owner | — | `200` extends `+1h` once, `409` next slot busy |
| `POST` | `/api/reservations/{id}/end-early` | Owner | — | `200` marks `COMPLETED`, frees seat |
| `DELETE` | `/api/reservations/{id}` | Owner/Admin | — | `204` marks `CANCELLED`, `403` if not owner |

---

## Tier 2 & Tier 4 Endpoints

| Method | Endpoint | Auth | Body | Responses |
| --- | --- | --- | --- | --- |
| `GET` | `/api/rooms` | Auth | — | `200` group study rooms + availability |
| `POST` | `/api/rooms/{id}/reserve` | Auth | `{memberEmails, durationHours}` | `201`, `409` if already booked |
| `POST` | `/api/waitlist` | Auth | `{seatId}` | `201` joins queue (10-min hold on release), `409` duplicate |
| `GET` | `/api/waitlist/mine` | Auth | — | `200` caller's active waitlist entries |
| `DELETE` | `/api/waitlist/{id}` | Owner | — | `204` |
| `POST` | `/api/favorites/{seatId}` / `DELETE` | Auth | — | `204` |
| `POST` | `/api/issues` | Auth | `{seatId, category, description}` | `201` sets seat `MAINTENANCE` |
| `GET` | `/api/notifications` | Auth | — | `200` `{unreadCount, items}` |
| `POST` | `/api/notifications/{id}/read` / `read-all` | Owner | — | `204` |
| `GET` | `/api/stats/me` | Auth | — | `200` `{hoursStudied, sessionsCompleted, mostUsedZone, streakDays, activeStrikes}` |

---

## Admin Endpoints (`ROLE_ADMIN` required — `403` for Students)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/analytics` | Occupancy `%`, hourly series, zone utilization, no-show rate, peak hour |
| `GET` | `/api/admin/issues` | List all reported seat issues |
| `PATCH` | `/api/admin/issues/{id}/resolve` | Resolve issue and restore seat to `ACTIVE` |
| `POST` | `/api/admin/exam-mode` | Toggle exam-season mode (`{enabled: boolean}`) |
| `GET` | `/api/admin/users/strikes` | List student strikes and suspension dates |
| `POST` | `/api/admin/users/{id}/strikes/reset` | Clear active strikes and lift suspension |
| `POST` | `/api/admin/announcements` | Publish announcement banner |
| `POST` / `DELETE` | `/api/admin/holidays` · `/{id}` | Manage closed holiday dates |
| `GET` | `/api/admin/audit-logs` | Latest 100 admin audit entries |
| `GET` | `/api/admin/export/reservations.csv` | Download reservations CSV |
| `GET` | `/api/admin/export/audit.csv` | Download audit log CSV |
| `GET` | `/api/admin/backup` | Download full JSON snapshot of all data |

---

## Consistent Error Response Format

```json
{
  "timestamp": "2026-12-16T14:30:00+05:30",
  "status": 409,
  "error": "Conflict",
  "message": "Seat FL2-Z3-14 is already reserved for the selected slot.",
  "path": "/api/reservations"
}
```
