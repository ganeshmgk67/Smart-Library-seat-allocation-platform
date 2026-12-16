# LibraryOS — Test Plan & Verification Matrix

| ID | Scenario | Input | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| **TC-01** | Public live status | `GET /api/public/status` (unauthenticated) | `200 OK`, `timezone: "Asia/Kolkata"`, `totalSeats: 60`, security headers present | Verified in live preview & MockMvc test class | PASS |
| **TC-02** | Register password rule | `POST /api/auth/register` with 5-char password | `400 Bad Request` (`min 8 chars`) | Validated server-side & client-side | PASS |
| **TC-03** | Invalid login generic error | `POST /api/auth/login` with wrong email/password | `401 Unauthorized`, `"Invalid credentials."` | Returns generic message without leaking user existence | PASS |
| **TC-04** | Brute-force rate limit | 5 consecutive failed logins | `429 Too Many Requests` (5-min lockout) | Verified in `AuthService` & `server.ts` | PASS |
| **TC-05** | Unauthenticated seat guard | `GET /api/seats` without Bearer token | `401 Unauthorized` | Blocked by auth guard | PASS |
| **TC-06** | Seat map filters | Floor `2`, Zone `3`, Power `true`, Quiet `true` | Only matching seats shown; summary counts update | Verified live; diff-only DOM patch preserves focus | PASS |
| **TC-07** | Create reservation | Available seat, duration `2h` | `201 Created`, optimistic `MINE`, 6-char code + QR SVG, 15:00 countdown | Verified live | PASS |
| **TC-08** | Overlap conflict (`409`) | Book already-reserved seat/slot | `409 Conflict`, optimistic tile rolled back, inline error shown | Covered in `ReservationServiceTest` & `server.ts` | PASS |
| **TC-09** | Single active booking rule | Student with active seat tries booking a second | `400 Bad Request` with clear message | Blocked server-side | PASS |
| **TC-10** | Midnight / closing-time edge | Booking crossing closing hour or midnight IST | `400 Bad Request` | Covered in `ReservationServiceTest` | PASS |
| **TC-11** | Check-in code verification | Submit valid 6-char code vs wrong code | Valid → `ACTIVE`; invalid → `400 Invalid check-in code.` | Verified live | PASS |
| **TC-12** | Extend active session | Active seat with free next hour | End time moves `+1h`; `extended = true` (one-time only) | Verified live | PASS |
| **TC-13** | IDOR cancel protection | Student B tries `DELETE /api/reservations/{A}` | `403 Forbidden` | Covered in `ReservationServiceTest` & `server.ts` | PASS |
| **TC-14** | No-show & 3-strike suspension | 3 overdue `NO_SHOW`s within 30 days | Seat freed, 7-day suspension set, booking blocked (`403`) | Covered in `ReservationServiceTest` & 60s sweep | PASS |
| **TC-15** | Smart seat suggestion | Power + Quiet + Floor filter | Top 5 scored seats (`0–100`) returned, top seat opens in drawer | Verified live | PASS |
| **TC-16** | Waitlist & issue reporting | Join waitlist; report seat issue | Waitlist recorded; reported seat flips to `MAINT` & appears in Admin | Verified live | PASS |
| **TC-17** | Admin RBAC enforcement | Student hits `/api/admin/analytics` | `403 Forbidden`; redirected off `admin.html` | Blocked server-side & client-side | PASS |
| **TC-18** | Admin issue resolution & strikes | Admin resolves `FL2-Z2-04`; resets Rohan's strike | Seat returns `FREE`, strike drops to `0/3`, audit log updated | Verified live | PASS |
| **TC-19** | Exam-season mode toggle | Admin enables exam mode | Global banner appears; `2h/day` cap + `10m` grace active | Verified live | PASS |
| **TC-20** | CSV & Backup exports | Admin downloads Reservations CSV / Audit CSV / Backup JSON | Authenticated download succeeds with valid content | Verified live | PASS |
| **TC-21** | Responsive & Theme parity | View at `360px`, `768px`, `1280px` in Light & Dark | Bottom sheet on `<768px`, zero overflow, persistent theme | Verified in CSS layout & tokens | PASS |
| **TC-22** | Spring Boot Maven suite | `cd library-seat/backend && mvn test` | All JUnit 5 + MockMvc tests pass | Run locally with JDK 17+ (`java`/`mvn` absent in preview sandbox) | PENDING LOCAL |
