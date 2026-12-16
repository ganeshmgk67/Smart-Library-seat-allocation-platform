# LibraryOS — System Architecture & Specification

> **Document Version:** 1.0 (Phase 1)  
> **Product:** LibraryOS — Smart Library Seat & Space Allocation Platform  
> **Time Zone Standard:** `Asia/Kolkata` (IST, UTC+05:30)  
> **Deployment Model:** Localhost single-command run (`http://localhost:8080`, zero cloud services) + AI Studio live web preview

---

## 1. Report-Ready Project Context

### 1.1 Problem Statement
Campus libraries suffer from inefficient seat utilization caused by **seat-hogging** (students leaving belongings on unoccupied desks for hours), **zero real-time visibility** (students walk across multiple floors searching for a power-equipped quiet seat), and **manual registers** for group study rooms that cannot prevent double-bookings or enforce fair usage limits during exam periods.

### 1.2 Objectives
1. Provide a real-time, floor-and-zone seat map showing availability, power outlets, quiet zones, and maintenance status.
2. Prevent double-booking race conditions via transactional server-side overlap checks and HTTP `409 Conflict` handling.
3. Enforce fair allocation policies automatically: 1 active booking per student, 4h/day limit (stricter in exam season), 15-minute check-in grace period with scheduled `NO_SHOW` release, and a 30-day rolling strike suspension system.
4. Provide smart seat suggestions, a 10-minute waitlist hold queue, group study room booking, issue reporting, and admin analytics with zero external cloud dependencies.
5. Demonstrate production-grade engineering: BCrypt authentication, rate limiting, IDOR authorization checks, parameterized JPA queries, `Asia/Kolkata` timezone consistency, and automated JUnit + MockMvc tests.

### 1.3 Scope
- **In Scope:** Multi-role auth (`STUDENT`, `ADMIN`), 3 floors × 3 zones (~60 seeded seats, smooth with 100+), reservations, check-in via code/QR, automated no-show scheduler, strikes & suspensions, library hours & holidays, smart suggestion, waitlist holds, group study rooms, favourites, issue tracking, notifications, student stats, admin SVG analytics, exam-season mode, announcements, audit log, CSV/SQL backup export.
- **Out of Scope:** Hardware IoT occupancy sensors, cloud hosting, email/SMS gateway integration, payment processing, mobile native apps.

### 1.4 Existing System vs. Proposed System

| Dimension | Existing Manual / Register System | Proposed LibraryOS Platform |
| --- | --- | --- |
| **Seat Discovery** | Walk floor-by-floor searching visually | Live Bento seat map filtered by floor, zone, time slot, power, quiet |
| **Seat-Hogging Control** | Unmonitored; desks stay blocked for hours | 15-min check-in grace period + `@Scheduled` auto-release + 3-strike suspension |
| **Conflict Prevention** | Paper conflicts / duplicate verbal bookings | `@Transactional` overlap checks + optimistic locking + `409 Conflict` rollback |
| **Group Study Rooms** | Handwritten desk ledger | Digital room schedule with capacity, projector/whiteboard metadata, member emails |
| **Maintenance Tracking** | Verbal complaints forgotten at help desk | In-app issue reporting with `MAINT` seat badge and admin resolution workflow |
| **Analytics & Audits** | No historical usage visibility | SVG occupancy-by-hour, zone utilization, no-show rate, immutable admin audit log |

---

## 2. Functional & Non-Functional Requirements

### 2.1 Functional Requirements

| ID | Category | Requirement |
| --- | --- | --- |
| **FR-01** | Auth | Users register and log in with email/password (`STUDENT` default); passwords hashed with BCrypt, minimum 8 chars validated server-side. |
| **FR-02** | Auth Security | Lock account/IP for 5 minutes after 5 consecutive failed logins; always return generic `"Invalid credentials"`. |
| **FR-03** | Authorization | Server never trusts client-supplied `userId` or `role`. Enforce IDOR checks on every reservation, check-in code, waitlist, and issue endpoint. |
| **FR-04** | Seat Map | Filter seats by floor (1–3), zone (1–3), time slot, power, quiet, and favourites; poll every 5–10s patching only changed tiles, pausing when tab is hidden. |
| **FR-05** | Reservations | Book available seats for `1h`, `2h`, or `4h` within opening hours, no past times, max 1 active booking per student, max 4h/day (tighter in exam season). |
| **FR-06** | My Bookings | View Active / Upcoming / History with filters; Cancel, Extend `+1h` (only if next block free and daily quota permits), or End Early. |
| **FR-07** | Check-In & No-Show | 15-min check-in grace period using 6-char code or QR. A `@Scheduled` job every 60s marks overdue bookings `NO_SHOW`, frees the seat, logs a strike, and triggers waitlist. |
| **FR-08** | Strikes | 3 `NO_SHOW` strikes within a rolling 30-day window triggers a 7-day booking suspension; Admin can reset strikes with audit logging. |
| **FR-09** | Hours & Holidays | Admin configures daily opening/closing times and holiday dates in `Asia/Kolkata`. Bookings outside hours or on holidays are rejected (`400`). |
| **FR-10** | Smart Suggestion | *"Find me a seat"* scores available seats against power, quiet, preferred floor, and contiguous duration preferences. |
| **FR-11** | Waitlist | Students join a waitlist for occupied/full seats or zones; when freed, the first queued student receives a 10-minute exclusive hold and notification. |
| **FR-12** | Group Rooms | Reserve study rooms with capacity, projector/whiteboard flags, and validated member email list. |
| **FR-13** | Favourites & Issues | Bookmark favourite seats; report maintenance issues placing the seat in `MAINTENANCE` until Admin resolves. |
| **FR-14** | Admin & Tier 3 | Occupancy-by-hour, zone utilization, no-show rate, peak hour SVG charts; exam-season mode toggle; announcements banner; audit log; CSV & backup export. |
| **FR-15** | Notifications & Stats | Bell notification centre with unread badge (10s polling); student stats (hours studied, top zone, streak days). |

### 2.2 Non-Functional Requirements

| ID | Attribute | Target |
| --- | --- | --- |
| **NFR-01** | **Performance** | API p95 `< 200ms` on localhost; seat map diff-updates smoothly with `100+` seats; zero unused JS/CSS frameworks. |
| **NFR-02** | **Reliability** | All overlap checks run inside `@Transactional` methods with DB-level version/uniqueness safeguards; midnight & closing-time boundaries tested. |
| **NFR-03** | **Security** | Parameterized JPA queries only, BCrypt (`strength=10`), CORS allowlist (`localhost`), security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), no stack traces or secrets in responses/logs. |
| **NFR-04** | **Usability & A11y** | WCAG 2.1 AA contrast, visible `:focus-visible` ring, focus trap + `Esc` in drawers/modals, keyboard-navigable seat map, never hue-only status. |
| **NFR-05** | **Compatibility** | Verified in Chrome, Edge, and Firefox at `360px`, `768px`, and `1280px` widths. |
| **NFR-06** | **Portability** | Runs offline on localhost via Spring Boot + H2 file mode (`http://localhost:8080`); MySQL configuration provided commented in `application.properties`. |
| **NFR-07** | **Observability** | Structured SLF4J request and error logging explicitly omitting passwords, tokens, and check-in codes. |

---

## 3. High-Level System Architecture & Dual Delivery

```text
library-seat/
├── frontend/                  # Source of truth: plain HTML, CSS, ES Modules (no build step)
│   ├── index.html             # Two-column Swiss Login / Register + live public status
│   ├── dashboard.html         # Student Bento Grid Dashboard
│   ├── admin.html             # Admin Console & SVG Analytics
│   ├── css/                   # tokens.css, base.css, layout.css, components.css
│   ├── js/                    # api.js, auth.js, seatmap.js, drawer.js, dashboard.js, admin.js, notifications.js
│   └── assets/                # Minimal icons / static assets
├── backend/                   # Java 17 + Spring Boot 3 (Maven)
│   ├── src/main/java/com/libraryos/
│   │   ├── config/            # Security, CORS, TimeZone (Asia/Kolkata), WebConfig, SeedData
│   │   ├── controller/        # REST controllers (thin layer, DTO validation only)
│   │   ├── service/           # Business logic (@Transactional, scoring, rate limiter, backups)
│   │   ├── scheduler/         # NoShowScheduler, WaitlistScheduler, SessionCompletionScheduler
│   │   ├── repository/        # Spring Data JPA repositories (parameterized queries only)
│   │   ├── model/             # JPA Entities & Enums
│   │   ├── dto/               # Request/Response records & Bean Validation annotations
│   │   └── exception/         # Domain exceptions + GlobalExceptionHandler
│   ├── src/main/resources/
│   │   ├── application.properties  # H2 file mode default + commented MySQL block
│   │   └── static/                 # Frontend mirrored here so Spring Boot serves at :8080
│   └── src/test/java/com/libraryos/  # JUnit 5 + MockMvc tests
├── docs/
│   ├── DESIGN_BRIEF.md
│   ├── ARCHITECTURE.md
│   ├── API.md                 # Produced in final documentation pass
│   └── TEST_PLAN.md           # Tabular test plan produced in final pass
└── README.md
```

> **Dual Delivery Note:** Inside this AI Studio environment, we will also provide a live, runnable web preview mirroring every LibraryOS feature, route, token, and `Asia/Kolkata` business rule so you can test the full workflow directly in the browser alongside the complete Spring Boot + H2 localhost codebase.

---

## 4. UML Diagrams (Mermaid — Report Ready)

### 4.1 Use Case Diagram

```mermaid
flowchart LR
    Guest([Unauthenticated User])
    Student([Student])
    Admin([Administrator])
    Scheduler([System Scheduler])

    subgraph LibraryOS ["LibraryOS Platform"]
        UC1["View Live Library Status"]
        UC2["Register / Login"]
        UC3["Browse & Filter Seat Map"]
        UC4["Use Smart Seat Suggestion"]
        UC5["Reserve Seat (1h/2h/4h)"]
        UC6["Check In via Code / QR"]
        UC7["Cancel / Extend / End Early"]
        UC8["Join & Claim Waitlist Hold"]
        UC9["Book Group Study Room"]
        UC10["Manage Favourites & Report Issue"]
        UC11["View Notifications & Study Stats"]
        UC12["Auto-Release No-Show & Issue Strike"]
        UC13["View SVG Analytics & Peak Hours"]
        UC14["Resolve Seat Maintenance Issues"]
        UC15["Toggle Exam-Season Mode"]
        UC16["Manage Hours, Holidays & Banners"]
        UC17["Reset Student Strikes"]
        UC18["View Audit Log & Export CSV/Backup"]
    end

    Guest --> UC1
    Guest --> UC2

    Student --> UC3
    Student --> UC4
    Student --> UC5
    Student --> UC6
    Student --> UC7
    Student --> UC8
    Student --> UC9
    Student --> UC10
    Student --> UC11

    Admin --> UC13
    Admin --> UC14
    Admin --> UC15
    Admin --> UC16
    Admin --> UC17
    Admin --> UC18

    Scheduler --> UC12
```

### 4.2 Entity-Relationship Diagram (All 13 Tables)

```mermaid
erDiagram
    USERS ||--o{ RESERVATIONS : "makes"
    USERS ||--o{ WAITLIST : "queues"
    USERS ||--o{ STRIKES : "incurs"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ SEAT_ISSUES : "reports"
    USERS ||--o{ AUDIT_LOGS : "performs"
    USERS ||--o{ FAVORITES : "saves"
    USERS ||--o{ ANNOUNCEMENTS : "publishes"

    SEATS ||--o{ RESERVATIONS : "allocated_for"
    SEATS ||--o{ WAITLIST : "watched_by"
    SEATS ||--o{ SEAT_ISSUES : "has"
    SEATS ||--o{ FAVORITES : "bookmarked_as"

    ROOMS ||--o{ RESERVATIONS : "booked_for"
    RESERVATIONS ||--o| STRIKES : "triggers"

    USERS {
        bigint id PK
        varchar email UK "indexed"
        varchar password_hash "BCrypt"
        varchar full_name
        varchar role "STUDENT | ADMIN"
        int failed_login_attempts
        timestamp locked_until "IST"
        timestamp suspended_until "IST nullable"
        timestamp created_at
    }

    SEATS {
        bigint id PK
        varchar code UK "e.g. FL2-Z3-14"
        int floor
        int zone
        boolean has_power
        boolean is_quiet
        varchar status "ACTIVE | MAINTENANCE"
        int version "optimistic lock"
    }

    ROOMS {
        bigint id PK
        varchar code UK "e.g. RM-201"
        varchar name
        int floor
        int capacity
        boolean has_projector
        boolean has_whiteboard
        boolean active
    }

    RESERVATIONS {
        bigint id PK
        bigint user_id FK "indexed"
        bigint seat_id FK "nullable, indexed"
        bigint room_id FK "nullable, indexed"
        timestamp start_time "indexed IST"
        timestamp end_time "indexed IST"
        varchar status "PENDING_CHECKIN | ACTIVE | COMPLETED | CANCELLED | NO_SHOW"
        varchar checkin_code "6-char uppercase"
        timestamp checked_in_at "nullable"
        boolean extended "default false"
        text member_emails "CSV for rooms"
        int version "optimistic lock"
        timestamp created_at
    }

    WAITLIST {
        bigint id PK
        bigint user_id FK "indexed"
        bigint seat_id FK "indexed"
        timestamp desired_start
        int duration_hours
        varchar status "WAITING | HELD | CLAIMED | EXPIRED | CANCELLED"
        timestamp hold_expires_at "10 min window"
        timestamp created_at
    }

    STRIKES {
        bigint id PK
        bigint user_id FK "indexed"
        bigint reservation_id FK "nullable"
        varchar reason "NO_SHOW"
        boolean reset_by_admin
        bigint reset_admin_id "nullable"
        timestamp created_at "indexed"
    }

    NOTIFICATIONS {
        bigint id PK
        bigint user_id FK "indexed"
        varchar type "BOOKING | REMINDER | WAITLIST | STRIKE | ISSUE | SYSTEM"
        varchar title
        text message
        boolean is_read "indexed"
        timestamp created_at
    }

    SEAT_ISSUES {
        bigint id PK
        bigint seat_id FK "indexed"
        bigint reporter_id FK
        varchar category "POWER | FURNITURE | NOISE | OTHER"
        text description
        varchar status "OPEN | RESOLVED"
        timestamp resolved_at "nullable"
        bigint resolved_by "nullable"
        timestamp created_at
    }

    LIBRARY_HOURS {
        bigint id PK
        varchar day_of_week UK "MONDAY..SUNDAY"
        time open_time "IST"
        time close_time "IST"
        boolean is_closed
    }

    HOLIDAYS {
        bigint id PK
        date holiday_date UK
        varchar description
    }

    ANNOUNCEMENTS {
        bigint id PK
        bigint created_by FK
        varchar title
        text body
        varchar kind "INFO | WARNING | EXAM_MODE"
        boolean active
        timestamp starts_at
        timestamp ends_at "nullable"
    }

    AUDIT_LOGS {
        bigint id PK
        bigint actor_id FK "indexed"
        varchar action "e.g. RESET_STRIKES"
        varchar target_type
        varchar target_id
        text details
        timestamp created_at "indexed"
    }

    FAVORITES {
        bigint id PK
        bigint user_id FK "UK(user_id, seat_id)"
        bigint seat_id FK
        timestamp created_at
    }
```

### 4.3 Class Diagram (Core Domain & Service Layer)

```mermaid
classDiagram
    class User {
        +Long id
        +String email
        +String passwordHash
        +Role role
        +int failedLoginAttempts
        +ZonedDateTime lockedUntil
        +ZonedDateTime suspendedUntil
        +isSuspended(now) boolean
    }
    class Seat {
        +Long id
        +String code
        +int floor
        +int zone
        +boolean hasPower
        +boolean isQuiet
        +SeatStatus status
        +Integer version
    }
    class Reservation {
        +Long id
        +User user
        +Seat seat
        +Room room
        +ZonedDateTime startTime
        +ZonedDateTime endTime
        +ReservationStatus status
        +String checkinCode
        +boolean extended
        +isWithinGracePeriod(now) boolean
    }
    class ReservationService {
        +createReservation(user, req) ReservationDto
        +checkIn(user, reservationId, code) ReservationDto
        +extendBooking(user, reservationId) ReservationDto
        +endEarly(user, reservationId) ReservationDto
        +cancel(user, reservationId) void
        +releaseNoShows() int
    }
    class SmartSuggestService {
        +suggestSeats(user, criteria) List~SeatScoreDto~
        -scoreSeat(seat, criteria, freeMinutes) int
    }
    class WaitlistService {
        +joinWaitlist(user, req) WaitlistDto
        +promoteNext(seatId, now) void
        +claimHold(user, waitlistId) ReservationDto
        +expireHolds() int
    }
    class StrikeService {
        +recordNoShowStrike(user, reservation) void
        +evaluateSuspension(user, now) void
        +resetUserStrikes(admin, userId) void
    }
    class AdminService {
        +getAnalytics(range) AnalyticsDto
        +toggleExamSeason(admin, enabled) SettingsDto
        +resolveIssue(admin, issueId) IssueDto
        +exportReservationsCsv() byte[]
        +exportDatabaseBackup() byte[]
    }

    User "1" --> "*" Reservation
    Seat "1" --> "*" Reservation
    ReservationService --> Reservation
    ReservationService --> StrikeService
    ReservationService --> WaitlistService
    SmartSuggestService --> Seat
    AdminService --> StrikeService
```

### 4.4 Sequence Diagram — Booking Flow & `409 Conflict` Handling

```mermaid
sequenceDiagram
    actor Student
    participant UI as Browser (drawer.js)
    participant API as ReservationController
    participant SVC as ReservationService (@Transactional)
    participant DB as H2 / MySQL DB

    Student->>UI: Click seat FL2-Z3-14, select 2h, click Reserve
    UI->>UI: Optimistically mark seat HOLD (MINE)
    UI->>API: POST /api/reservations {seatId, startTime, durationHours}
    API->>API: Extract authenticated user from session/token (never body)
    API->>SVC: createReservation(authUser, request)
    SVC->>SVC: Check suspension, library hours, holidays, past-time, 1-active, 4h/day
    SVC->>DB: SELECT overlapping reservations (PENDING_CHECKIN / ACTIVE)
    alt Overlap found OR seat under MAINTENANCE
        DB-->>SVC: Existing overlapping row
        SVC-->>API: throw ConflictException("Seat already reserved for this slot")
        API-->>UI: 409 Conflict {code, message, timestamp}
        UI->>UI: Rollback optimistic tile & show inline error banner
    else Free slot
        SVC->>DB: INSERT reservation (PENDING_CHECKIN, 6-char checkinCode)
        DB-->>SVC: Saved reservation
        SVC->>DB: INSERT notification (Check in within 15 min)
        SVC-->>API: 201 Created ReservationDto
        API-->>UI: ReservationDto + checkinCode
        UI->>UI: Confirm tile state & open Active Session Countdown (15:00)
    end
```

### 4.5 Sequence Diagram — Scheduled No-Show Release & Strike Evaluation

```mermaid
sequenceDiagram
    participant Cron as NoShowScheduler (every 60s, IST)
    participant SVC as ReservationService
    participant DB as H2 / MySQL DB
    participant Strike as StrikeService
    participant Wait as WaitlistService

    Cron->>SVC: releaseNoShows(Clock.now(Asia/Kolkata))
    SVC->>DB: Find PENDING_CHECKIN where start_time <= now - 15 min
    loop Each overdue reservation
        SVC->>DB: UPDATE status = NO_SHOW
        SVC->>Strike: recordNoShowStrike(user, reservation)
        Strike->>DB: INSERT strikes (reason=NO_SHOW, created_at=now)
        Strike->>DB: COUNT strikes in last 30 days (not reset_by_admin)
        alt Count >= 3
            Strike->>DB: UPDATE users SET suspended_until = now + 7 days
            Strike->>DB: INSERT notification (7-day suspension notice)
        else Count < 3
            Strike->>DB: INSERT notification (Strike count warning)
        end
        SVC->>Wait: promoteNext(seatId, now)
        Wait->>DB: If WAITING exists -> SET HELD, hold_expires_at = now + 10 min
        Wait->>DB: INSERT notification (Seat held for 10 min)
    end
```

### 4.6 Activity Diagram — Check-In Flow (Code / QR)

```mermaid
flowchart TD
    A([Start: Student arrives at seat]) --> B[Open Active Session Card]
    B --> C{Within 15-min grace period?}
    C -- No --> D[Scheduler marks NO_SHOW & frees seat]
    D --> E([End: Strike recorded])
    C -- Yes --> F[Enter 6-char code OR scan QR]
    F --> G[POST /api/reservations/:id/check-in]
    G --> H{Auth user == owner?}
    H -- No --> I[Return 403 Forbidden - IDOR blocked]
    I --> Z([End])
    H -- Yes --> J{Code matches & status == PENDING_CHECKIN?}
    J -- No --> K[Return 400 Invalid check-in code]
    K --> F
    J -- Yes --> L[Update status = ACTIVE, set checked_in_at = now IST]
    L --> M[Switch UI timer to remaining session duration]
    M --> Z
```

---

## 5. REST API Contract Summary

All protected endpoints require a valid session token (`Authorization: Bearer <token>` or `HttpOnly` session cookie). All errors return:

```json
{
  "timestamp": "2026-12-16T14:30:00+05:30",
  "status": 409,
  "error": "Conflict",
  "message": "Seat FL2-Z3-14 is already reserved during 14:00-16:00 IST.",
  "path": "/api/reservations"
}
```

### Public & Auth
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/public/status` | Public | Live open/closed status (IST), hours, free/total seats, active banner |
| `POST` | `/api/auth/register` | Public | Create `STUDENT` account (BCrypt, password ≥ 8 chars) |
| `POST` | `/api/auth/login` | Public | Authenticate; locks 5 min after 5 failures |
| `POST` | `/api/auth/logout` | Auth | Invalidate current token/session |
| `GET` | `/api/auth/me` | Auth | Current user profile, strike count, suspension window |

### Seats, Smart Suggestion & Reservations
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/seats` | Auth | List seats with computed status for `floor`, `zone`, `date`, `startTime`, `duration`, `power`, `quiet`, `favouritesOnly` |
| `GET` | `/api/seats/{id}/timeline` | Auth | Free/booked blocks for the selected day (`08:00–22:00 IST`) |
| `POST` | `/api/seats/suggest` | Auth | Scored smart seat recommendations |
| `POST` | `/api/reservations` | Student | Create booking (`409` on overlap, `400` on rule violation) |
| `GET` | `/api/reservations/mine` | Student | Active, Upcoming, or History filtered list |
| `POST` | `/api/reservations/{id}/check-in` | Owner | Verify 6-char/QR code, transition to `ACTIVE` |
| `POST` | `/api/reservations/{id}/extend` | Owner | Extend `+1h` if next block is free & daily quota allows |
| `POST` | `/api/reservations/{id}/end-early` | Owner | Complete early, free seat, promote waitlist |
| `DELETE` | `/api/reservations/{id}` | Owner/Admin | Cancel upcoming/pending booking, promote waitlist |

### Rooms, Waitlist, Favourites, Issues, Notifications & Stats
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/rooms` | Auth | List group study rooms + availability |
| `POST` | `/api/rooms/{id}/reserve` | Student | Reserve room with `memberEmails[]` |
| `POST` | `/api/waitlist` | Student | Join waitlist for an occupied seat |
| `GET` | `/api/waitlist/mine` | Student | Active queue items & 10-min holds |
| `POST` | `/api/waitlist/{id}/claim` | Owner | Claim held seat before 10-min expiry |
| `DELETE` | `/api/waitlist/{id}` | Owner | Leave waitlist |
| `POST` | `/api/favorites/{seatId}` / `DELETE` | Student | Toggle favourite seat |
| `POST` | `/api/issues` | Student | Report seat maintenance issue (sets seat `MAINTENANCE`) |
| `GET` | `/api/notifications` | Auth | List notifications + unread count |
| `POST` | `/api/notifications/{id}/read` / `read-all` | Owner | Mark notification(s) read |
| `GET` | `/api/stats/me` | Student | Hours studied, top zone, streak, strike count |

### Admin Endpoints (`ROLE_ADMIN` required on every route)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/analytics` | Occupancy by hour, zone utilization, no-show rate, peak hour |
| `GET` / `PATCH` | `/api/admin/issues` · `/{id}/resolve` | Triage and resolve seat issues, restore seat to `ACTIVE` |
| `GET` / `PUT` | `/api/admin/settings` | Toggle exam-season mode & configurable booking limits |
| `GET` / `PUT` | `/api/admin/hours` | Update weekly opening/closing hours (`Asia/Kolkata`) |
| `GET` / `POST` / `DELETE` | `/api/admin/holidays` | Manage closed holiday dates |
| `GET` / `POST` / `DELETE` | `/api/admin/announcements` | Publish / archive banner announcements |
| `GET` / `POST` | `/api/admin/users/strikes` · `/{id}/reset` | View strikes/suspensions & reset strikes |
| `GET` | `/api/admin/audit-logs` | Paginated audit log of all admin actions |
| `GET` | `/api/admin/export/reservations.csv` | Download reservations CSV |
| `GET` | `/api/admin/export/audit.csv` | Download audit log CSV |
| `GET` | `/api/admin/backup` | Download full database backup snapshot |

---

## 6. Business Rules & Time Zone Policy

### 6.1 Configurable Booking Rules
| Rule | Normal Mode | Exam-Season Mode |
| --- | --- | --- |
| Max active/upcoming bookings per student | `1` | `1` |
| Max reservation duration per slot | `4h` (`1h`, `2h`, `4h`) | `2h` (`1h`, `2h`) |
| Max total hours per student per day | `4h` | `2h` |
| Check-in grace period | `15 minutes` | `10 minutes` |
| Extension allowed | `+1h` once (if free & within daily cap) | `+1h` only within daily cap |
| Waitlist hold window | `10 minutes` | `10 minutes` |
| Strike suspension threshold | `3 no-shows in 30 days → 7-day suspension` | `3 no-shows in 30 days → 7-day suspension` |
| Default opening hours (`Asia/Kolkata`) | `08:00 – 22:00 IST` (Mon–Sat), `09:00 – 18:00 IST` (Sun) | Extended `07:00 – 23:00 IST` |

### 6.2 `Asia/Kolkata` Time Zone Strategy
- JVM startup sets `TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"))` and injects a `Clock.system(ZoneId.of("Asia/Kolkata"))` Spring Bean into every service and scheduler (making unit testing midnight/closing-time edge cases deterministic via `Clock.fixed(...)`).
- All timestamps serialize in ISO-8601 with `+05:30` offset.
- Frontend countdowns compute delta directly against server `endTime` / `graceDeadline` epoch timestamps formatted explicitly in `timeZone: 'Asia/Kolkata'`.
- **Edge cases explicitly tested:** Booking crossing closing time (`21:00 + 2h` when library closes `22:00`), midnight rollover (`23:55` → `00:05`), holiday blackout day, and 15-min grace expiry across the closing boundary.

### 6.3 Smart Seat Suggestion Scoring Formula (Max 100 pts)
For every seat that is `ACTIVE` and free for the requested contiguous window:
- **+40 pts:** Requested power outlet matches (`hasPower == true`)
- **+30 pts:** Requested quiet zone matches (`isQuiet == true`)
- **+15 pts:** Matches preferred floor
- **+10 pts:** Contiguous free duration exceeds requested duration by `>= 1h` (allows future extension)
- **+5 pts:** Seat is in the student's `favorites` list
- Tie-breaker: lowest current floor occupancy percentage, then ascending seat code.

---

## 7. Security & Logging Architecture

- **Password Storage:** `BCryptPasswordEncoder(10)`. Hashes are `@JsonIgnore`d and never included in DTOs or logs.
- **Rate Limiting:** In-memory sliding tracker keyed by `(normalizedEmail, clientIp)`. After `5` consecutive failures, locks for `5 minutes` returning `429 Too Many Requests` with generic message and `Retry-After` header.
- **IDOR Prevention:** Every mutating or single-record endpoint queries with `authUser.getId()` ownership verification (`403 Forbidden` if another student's ID is requested).
- **CORS Allowlist:** Permits `http://localhost:8080`, `http://127.0.0.1:8080`, and `http://localhost:3000` only; no wildcard `*` with credentials.
- **Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, baseline CSP.
- **SQL Injection Defense:** 100% Spring Data JPA derived queries and `@Query` named parameters; zero string-concatenated SQL.
- **SLF4J Logging:** Structured log lines (`method`, `path`, `status`, `durationMs`, `userId`) — strictly **never** logging passwords, Bearer tokens, or check-in codes.
- **Backup & Restore:** Admin backup endpoint exports timestamped SQL/CSV snapshot of all 13 tables; restore procedure documented in `README.md` (`H2 RunScript` / MySQL CLI).

---

## 8. Seed Data Specification (Phase 2)

- **Users (4):** `1 ADMIN` (`admin@libraryos.edu`), `3 STUDENTS` (`ananya@libraryos.edu`, `rohan@libraryos.edu`, `meera@libraryos.edu`) with documented demo credentials.
- **Seats (60):** `3 floors × 3 zones` (`FL1-Z1-01`..`FL3-Z3-06/07`), balanced mix of power outlets, quiet zones, and 1 seeded `MAINTENANCE` seat with an open issue.
- **Group Rooms (3):** `RM-101` (cap 4, whiteboard), `RM-201` (cap 6, projector + whiteboard), `RM-301` (cap 8, projector + whiteboard).
- **Operational Data:** Default Mon–Sun `library_hours`, 2 upcoming `holidays`, 2 active `announcements`, sample `reservations` (active, upcoming, completed, no-show history), 1 sample `strike`, sample `notifications`, sample `audit_logs`, and sample `favorites`.

---

## 9. Git Workflow & Commit Convention

Initialize a local Git repository with `.gitignore` excluding `target/`, `*.db`, `*.mv.db`, `*.trace.db`, `.env`, IDE files (`.idea/`, `.vscode/`), and `logs/`.

Commit at the end of every phase using Conventional Commits:
- Phase 1: `docs: add DESIGN_BRIEF.md and ARCHITECTURE.md with Mermaid UML diagrams`
- Phase 2: `feat(backend): add entities, seed data, auth, reservations, and conflict tests`
- Phase 3: `feat(frontend): add design tokens, layout system, api client, and auth views`
- Phase 4: `feat(student): build bento dashboard, diff-polling seat map, and booking drawer`
- Phase 5: `feat(tier1): add 15m no-show scheduler, QR check-in, hours, holidays, and strikes`
- Phase 6: `feat(admin): add SVG analytics, exam-season mode, audit log, and exports`
- Phase 7: `feat(tier2-4): add smart suggest, waitlist holds, rooms, issues, notifications, and stats`
- Phase 8: `chore(audit): complete visual, ux, security audits, TEST_PLAN, and demo script`
