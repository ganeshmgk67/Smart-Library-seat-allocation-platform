# LibraryOS — Smart Library Seat & Space Allocation Platform

LibraryOS is a campus seat and study room allocation platform built with a **Bento Grid / Swiss Modernist** design system, real-time occupancy visibility, conflict-safe reservations (`409 Conflict`), automated 15-minute no-show release, a rolling 30-day strike policy, and a role-protected Admin Analytics console — running entirely on **localhost with zero cloud services**.

---

## Features

- **Core:** BCrypt auth (`STUDENT` / `ADMIN`), 5-attempt / 5-min login rate limiting, live seat map across 3 floors × 3 zones (60 seats, diff-only polling pausing when tab is hidden), accessible slide-over booking drawer (bottom sheet on mobile), day timeline, optimistic UI with `409` rollback, My Bookings (`Active` / `Upcoming` / `History`).
- **Tier 1:** 15-minute check-in grace period with 60s `@Scheduled` `NO_SHOW` release, 6-char code + inline SVG QR check-in, library hours & holiday enforcement (`Asia/Kolkata`), 3-strike / 30-day → 7-day suspension policy.
- **Tier 2:** Smart seat suggestion (*"Find me a seat"* scoring below), waitlist queue with 10-minute hold window, group study rooms (capacity, projector/whiteboard, member emails), favourite seats, maintenance issue reporting.
- **Tier 3:** Admin Console with plain inline SVG analytics (Occupancy by Hour, Zone Utilization, No-Show Rate, Peak Hour), Exam-Season Mode toggle (`2h/day`, `10m` grace), announcements banner, holiday manager, strike reset, audit log, CSV & JSON backup export.
- **Tier 4:** Notification centre (bell icon, unread badge, 10s polling) and student stats (hours studied, streak, top zone, strikes).

---

## Tech Stack

- **Frontend:** Plain HTML5, CSS3 (custom properties, zero frameworks), Vanilla JavaScript ES Modules.
- **Backend (Localhost Submission):** Java 17, Spring Boot 3.2.5 (Web, Data JPA, Validation, Scheduling, BCrypt), H2 file mode (MySQL config commented in `application.properties`).
- **Live Preview Runtime:** Node/Express (`server.ts`) serving the exact plain HTML/CSS/JS frontend and matching REST API on port `3000`.

---

## Running Locally

### Option 1 — Spring Boot Single-Command Run (`http://localhost:8080`)
Prerequisites: **JDK 17+** and **Maven 3.8+**.
```bash
cd library-seat/backend
mvn test               # Run JUnit 5 + MockMvc tests
mvn spring-boot:run    # Starts server + H2 DB + static frontend at http://localhost:8080
```
Frontend files in `library-seat/frontend/` are already mirrored into `library-seat/backend/src/main/resources/static/`. After editing frontend source, copy updates with:
```bash
cp -r library-seat/frontend/* library-seat/backend/src/main/resources/static/
```

### Option 2 — Preview Server (`http://localhost:3000`)
```bash
npm run dev
```

### GitHub Pages
GitHub Pages publishes the static frontend from `library-seat/frontend/`. It cannot run the Node or Spring Boot backend, so sign-in, registration, reservations, and other API features need a separately hosted backend.

### Deploying the API (Render + Neon)
The included root `render.yaml` deploys the Spring Boot API to Render's free web service. Neon provides the PostgreSQL database so accounts and reservations persist across backend restarts.

1. Create a PostgreSQL project on [Neon](https://neon.tech/) and copy its connection host, database name, username, and password.
2. In Neon, use the direct connection details (not the pooled connection). Set `SPRING_DATASOURCE_URL` to `jdbc:postgresql://<host>/<database>?sslmode=require`, and set the matching username and password as `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD`.
3. In [Render](https://render.com/), create a Blueprint from this repository and accept the `render.yaml` configuration. Enter the Neon values and a new strong `LIBRARYOS_SEED_ADMIN_PASSWORD` when prompted, then deploy. The API URL will look like `https://libraryos-api.onrender.com`.
4. Put the API origin (no trailing slash) in `library-seat/frontend/js/config.js` as `API_BASE_URL`, commit and push that change, then wait for GitHub Pages to redeploy.

The Render free service may take a short time to wake after inactivity. If you run the app locally with Spring Boot, leave `API_BASE_URL` empty so requests use the local server.

---

## Demo Logins

| Role | Email | Password | Seeded State |
| --- | --- | --- | --- |
| **Admin** | `admin@libraryos.edu` | `Admin@1234` | Full access to `admin.html` & exports |
| **Student** | `ananya@libraryos.edu` | `Student@1234` | Clear record (`0 / 3` strikes), sample history |
| **Student** | `rohan@libraryos.edu` | `Student@1234` | `1 / 3` sample no-show strike banner |
| **Student** | `meera@libraryos.edu` | `Student@1234` | Clear record (`0 / 3` strikes) |

---

## Smart Seat Suggestion Scoring Formula (Max 100 pts)

1. `+40` — Power outlet matches preference (`+20` baseline if not required)
2. `+30` — Quiet zone matches preference (`+15` baseline if not required)
3. `+15` — Preferred floor matches (`+10` baseline if no preference)
4. `+10` — Contiguous free headroom available immediately
5. `+5` — Seat is saved in user's favourites

---

## Folder Structure

```text
library-seat/
├── frontend/
│   ├── index.html, dashboard.html, admin.html
│   ├── css/ (tokens.css, base.css, layout.css, components.css)
│   └── js/  (api.js, auth.js, seatmap.js, drawer.js, dashboard.js, admin.js, notifications.js)
├── backend/
│   ├── pom.xml
│   └── src/ (config, controller, service, scheduler, repository, model, dto, exception, resources/static, test)
├── docs/
│   ├── DESIGN_BRIEF.md
│   ├── ARCHITECTURE.md   (with 6 Mermaid UML diagrams)
│   ├── API.md
│   └── TEST_PLAN.md
└── README.md
```

---

## Backup & Restore

- **Export:** Admin Console → **Download backup** (`GET /api/admin/backup`), plus **Reservations CSV** and **Audit CSV**.
- **Restore (H2 file mode):** Stop the server, replace `./data/libraryos.mv.db` from backup (or run `org.h2.tools.RunScript -url jdbc:h2:file:./data/libraryos -script backup.sql`), then restart Spring Boot.

---

## Final Three-Stage Audit Report

### 1. Visual Audit
- ✅ Strictly flat Bento Grid + Swiss Modernist aesthetic: zero gradients, glows, drop shadows, glassmorphism, or decorative pulsing dots.
- ✅ Exact light (`#FAFAFA` / `#FFFFFF`) and dark (`#09090B` / `#121215`) CSS custom property tokens persisted in `localStorage`.
- ✅ `Inter` + `JetBrains Mono` (`tabular-nums`) consistently enforced for seat IDs, timers, KPI counts, percentages, and `IST` timestamps.
- ✅ Zero hue-only status communication: every seat tile pairs colour with an explicit code (`FREE`, `HOLD`, `BUSY`, `MINE`, `MAINT`) and SVG amenity icons.

### 2. UX Audit
- ✅ Two-column Swiss login/register screen with live API status on left and form on right (no centered marketing hero).
- ✅ Diff-only seat map updates every 6s without tearing down focus or scroll; pauses automatically when tab is hidden.
- ✅ Booking drawer includes focus trap, `Esc` to close, day timeline, duration selector, and optimistic UI with rollback on `409`.
- ✅ Intentionally adapts below `768px` (tested at `360px` / `768px` / `1280px`): single-column Bento stack and thumb-friendly bottom sheet drawer.
- ✅ Every control has working handlers and flat skeleton / empty / inline error / toast states (zero `window.alert`).

### 3. Engineering & Security Audit
- ✅ BCrypt (`strength=10`) / `scrypt` password hashing, min 8-char validation, 5-attempt / 5-min login lockout, generic `"Invalid credentials."`.
- ✅ Server-derived user identity & IDOR protection on every reservation, check-in, waitlist, notification, and cancel endpoint (`403 Forbidden`).
- ✅ Admin routes strictly enforce `ROLE_ADMIN` (`403 Forbidden` for students).
- ✅ Parameterized JPA queries only, security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), localhost CORS allowlist, safe SLF4J logging without secrets.
- ⚠️ **Note for local verification:** JDK 17 / Maven are not pre-installed in the AI Studio web container, so run `mvn test` locally before the viva to verify the Spring Boot JUnit/MockMvc suite passes against H2.

---

## Viva Demo Script (Recommended Order)

1. **Login Screen (`index.html`)** — Point out live `Asia/Kolkata` status, toggle Light ↔ Dark mode, demonstrate a wrong password (`"Invalid credentials."`).
2. **Sign in as Student (`ananya@libraryos.edu`)** — Walk through the Bento KPI strip, Floor/Zone/Amenity filters, and `updated Ns ago` live polling.
3. **Smart Seat Suggestion** — Click **Find me a seat** to open the top scored seat in the Booking Drawer; explain the 100-point scoring formula.
4. **Booking & Check-In** — Show the day timeline, reserve for `2h`, highlight the optimistic `MINE` tile, 15:00 countdown, inline SVG QR code, check in, and `Extend +1h`.
5. **Waitlist & Issue Reporting** — Open an occupied seat to join the waitlist; report an issue on another seat to flip it to `MAINT`.
6. **Strike Warning (`rohan@libraryos.edu`)** — Sign in as Rohan to show the `1 / 3` rolling 30-day strike banner and notification bell unread badge.
7. **Admin Console (`admin@libraryos.edu`)** — Review SVG Occupancy by Hour & Zone Utilization charts, toggle **Exam-season mode**, resolve `FL2-Z2-04`, reset Rohan's strike, inspect the Audit Log, and download CSV/backup exports.
8. **Mobile View (`360px`)** — Resize browser to show single-column collapse and the bottom-sheet booking drawer.
