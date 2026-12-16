# LibraryOS — Design Brief

> **Document Version:** 1.0 (Phase 1)  
> **Product:** LibraryOS — Smart Library Seat & Space Allocation Platform  
> **Aesthetic Direction:** Bento Grid Modular + Swiss Modernist Structured  
> **Default Theme:** Light mode default, persistent dark mode toggle (`localStorage`)  
> **Time Zone Standard:** `Asia/Kolkata` (IST, UTC+05:30)

---

## 1. Design Philosophy

LibraryOS is a high-utility campus infrastructure tool, not a marketing website. Every screen is engineered to answer one operational question as quickly as possible:

- **Students:** *Which seat or room matching my needs is free right now, how long can I keep it, and when must I check in?*
- **Administrators:** *How full is the library right now, where are bottlenecks or maintenance issues occurring, and are fairness rules being enforced?*

The visual system borrows the structural discipline of Swiss modernist typography and the modular clarity of Linear, Vercel, and Stripe dashboards: flat surfaces, crisp `1px` hairline borders, disciplined negative space, tabular numeric alignment, and semantic color reserved exclusively for seat and session status.

### Mandatory Anti-AI-Slop Rules
- **No ornamental effects:** Zero gradients, glows, glassmorphism (`backdrop-filter`), drop shadows, floating blobs, 3D shapes, or decorative icons.
- **No fake content:** Zero marketing slogans (e.g., *"Transform your study workflow"*), fake testimonials, fake statistics, or decorative logos. Every label is functional and specific (e.g., `Check in within 12:40`, `Floor 2 · Zone 3 · 8 of 14 free`).
- **No centered-hero landing page:** Entry at `index.html` is a strict two-column Swiss composition — left column displays the product identity and live library status fetched from the API; right column displays the authentication form.
- **No cards inside cards:** Inside each Bento module, separate sub-sections using whitespace and `1px` hairline dividers (`border-top` / `border-bottom`), never nested rounded boxes.
- **No hue-only state communication:** Every seat status uses color **plus** an explicit icon or text label (`FREE`, `HOLD`, `BUSY`, `MINE`, `MAINT`).
- **No decorative pulsing dots or thick left accent bars:** Status indicators reflect real live API state only; modules use uniform `1px` borders on all four sides.
- **Zero dead UI:** Every button, filter, tab, link, and control executes a real workflow backed by an API endpoint.

---

## 2. Visual Identity & Tone

| Attribute | Specification |
| --- | --- |
| **Product Wordmark** | `LibraryOS` (single-line display wordmark, SemiBold `600`, tight tracking `-0.02em`) |
| **Voice & Copy** | Direct, neutral, specific, plain English. Verbs for actions (`Reserve seat`, `Check in`, `Extend +1h`, `End early`, `Resolve issue`). |
| **Primary Polarity** | Light mode default (`#FAFAFA` canvas, `#FFFFFF` surfaces). Dark mode toggle persists via `localStorage` (`libraryos.theme`). |
| **Contrast Standard** | WCAG 2.1 AA minimum (`>= 4.5:1` for body text, `>= 3.0:1` for large text and UI borders/icons). |
| **Elevation Strategy** | Strictly flat (single elevation level). Depth is communicated through surface contrast + `1px` hairline borders, never box shadows. |

---

## 3. Typography

Maximum **2 font families** are permitted across the entire application, loaded cleanly with system fallbacks:

1. **UI Sans:** `Inter`, `-apple-system`, `BlinkMacSystemFont`, `"Segoe UI"`, `sans-serif`
2. **Monospace (Data & IDs):** `JetBrains Mono`, `ui-monospace`, `SFMono-Regular`, `Menlo`, `monospace`

### Mandatory Monospace + Tabular Numerals Rule
Every **seat ID** (`FL2-Z3-14`), **room ID** (`RM-201`), **check-in code**, **countdown timer** (`12:40`), **timestamp** (`14:30 IST`), **duration** (`2h 00m`), **KPI count**, and **percentage** (`68%`) **must** use `JetBrains Mono` with:

```css
font-family: var(--font-mono);
font-variant-numeric: tabular-nums;
```

This prevents layout jitter while live timers tick every second and ensures vertical alignment in tables and KPI strips.

### Type Scale

| Role | Size | Weight | Line Height | Tracking | Font Family | Usage |
| --- | --- | --- | --- | --- | --- | --- |
| **Page Title** | `24px` (`1.5rem`) | `600` | `1.25` | `-0.02em` | Inter | Top page header (`Student Dashboard`, `Admin Console`) |
| **KPI Value** | `28px` (`1.75rem`) | `600` | `1.15` | `-0.02em` | JetBrains Mono | Occupancy numbers, active countdown |
| **Module Title** | `14px` (`0.875rem`) | `600` | `1.4` | `-0.01em` | Inter | Bento module header (left side) |
| **Body** | `14px` (`0.875rem`) | `400` | `1.5` | `0` | Inter | Standard text, tables, form labels, drawer details |
| **Button / Control** | `13px` (`0.8125rem`) | `500` | `1.2` | `0` | Inter | Single-line buttons, tabs, segmented filters |
| **Caption / Meta** | `12px` (`0.75rem`) | `400` | `1.4` | `0` | Inter / Mono | Muted metadata, `updated 4s ago`, seat labels |

---

## 4. Colour Tokens (`css/tokens.css`)

All colours are defined as CSS custom properties on `:root` (light default) and overridden cleanly under `[data-theme="dark"]` (no `!important` hacks).

### Surface, Border & Text Tokens

| Token | Light Mode | Dark Mode | Purpose |
| --- | --- | --- | --- |
| `--bg-canvas` | `#FAFAFA` | `#09090B` | Page background canvas |
| `--bg-surface` | `#FFFFFF` | `#121215` | Bento modules, drawer, modals, tables |
| `--bg-surface-2` | `#F4F4F5` | `#18181B` | Hover states, segmented control tracks, skeleton base |
| `--border-hairline` | `#E4E4E7` | `#27272A` | All `1px` borders and internal hairline dividers |
| `--border-strong` | `#D4D4D8` | `#3F3F46` | Active input focus edge / hovered tile outline |
| `--text-primary` | `#09090B` | `#FAFAFA` | Headings, body copy, active values |
| `--text-muted` | `#71717A` | `#A1A1AA` | Captions, placeholders, secondary metadata |
| `--action-primary-bg` | `#18181B` | `#FAFAFA` | Primary buttons (monochrome slate, inverted in dark) |
| `--action-primary-text` | `#FFFFFF` | `#09090B` | Primary button label text |
| `--action-primary-hover` | `#27272A` | `#E4E4E7` | Primary button hover state |
| `--focus-ring` | `#2563EB` | `#60A5FA` | Visible `2px` outline on `:focus-visible` (`offset: 2px`) |

### Semantic Seat Status Tokens (Strict Status-Only Usage)

Status colours are **never** used for decoration, branding, or navigation accents. Each status always pairs with a text label/code and a tiny geometric icon.

| State | Primary Colour | Light Badge Fill | Dark Badge Fill | Label / Icon Pair | Meaning |
| --- | --- | --- | --- | --- | --- |
| **Available** | `#10B981` | `#ECFDF5` | `#052E16` | `● FREE` (check icon) | Open for immediate reservation |
| **Reserved / Pending** | `#F59E0B` | `#FFFBEB` | `#451A03` | `◐ HOLD` (clock icon) | Booked, awaiting 15-min check-in or waitlist hold |
| **Occupied / Unavailable** | `#F43F5E` | `#FFF1F2` | `#4C0519` | `■ BUSY` (lock/user icon) | Checked-in active session or outside slot |
| **Selected by Me** | `#2563EB` | `#EFF6FF` | `#172554` | `★ MINE` (star/check icon) | Currently selected tile or user's own booking |
| **Maintenance** | `#71717A` | `#F4F4F5` | `#27272A` | `⚠ MAINT` (wrench icon) | Temporarily disabled due to open seat issue |

### Chart Colour Mapping (Admin Analytics — Plain SVG/Canvas)
- Occupancy bar / line: `--text-primary` (`#18181B` / `#FAFAFA`) and `--status-available` (`#10B981`)
- No-show series: `--status-occupied` (`#F43F5E`)
- Reserved-pending series: `--status-pending` (`#F59E0B`)
- Gridlines & axis labels: `--border-hairline` and `--text-muted`

---

## 5. Grid System, Spacing Scale & Shape Language

### Spacing Scale (Strict Multiples of 4)
| Token | Value | Primary Usage |
| --- | --- | --- |
| `--space-1` | `4px` | Icon-to-label tight gap, inline badge padding |
| `--space-2` | `8px` | Control internal gap, seat tile padding, form helper offset |
| `--space-3` | `12px` | Seat grid gap, compact list row spacing |
| `--space-4` | `16px` | Bento grid gap (mobile/tablet), compact module padding |
| `--space-6` | `24px` | Bento grid gap (desktop `>= 1024px`), standard module padding |
| `--space-8` | `32px` | Major page section separation, login split-column padding |

### Shape & Border Language
- **Bento modules / panels / dialogs:** `border-radius: 12px`, `border: 1px solid var(--border-hairline)`.
- **Buttons / inputs / segmented controls / seat tiles:** `border-radius: 8px` (nested inner tabs/pills `6px` following $r_{\text{inner}} = r_{\text{outer}} - \text{padding}$).
- **Drawer (desktop):** Slide-over right panel (`width: 400px`, full height, `1px` left border).
- **Drawer (mobile `< 768px`):** Bottom sheet (`width: 100%`, `max-height: 85vh`, top corners `12px`, drag-handle bar for thumb reach).

### Responsive Breakpoints & Layout Blueprints

| Breakpoint | Width | Layout Strategy |
| --- | --- | --- |
| **Desktop** | `>= 1280px` | Max container `1360px` centered. Asymmetric 12-column Bento grid (`24px` gap). KPI strip spans full width (4 equal cells). Main row: Seat Map (8 cols) + Active Session / Announcements rail (4 cols). Secondary row: My Bookings (8 cols) + Quick Stats / Rooms / Waitlist (4 cols). |
| **Tablet** | `768px – 1279px` | 2-column Bento grid (`16px` gap). Filter bar wraps cleanly to two aligned rows. Seat Map spans full width above paired Active Session & My Bookings modules. |
| **Mobile** | `< 768px` (tested at `360px`) | Intentional single-column stack (`16px` outer padding, `12px` gap). Compact sticky header (`<= 56px`, `< 10%` of viewport height). Horizontally scrollable floor/zone filter bar. Seat tiles resize to `>= 44px` touch targets (3 columns per zone row). Booking drawer converts to a bottom sheet with fixed bottom Confirm CTA. |

---

## 6. Page Compositions

### A. Login / Register (`index.html`)
Structured two-column Swiss composition (stacks cleanly on `< 768px` with live status condensed above the form):
- **Left Column:** `LibraryOS` wordmark, concise functional description (*"Campus seat, study room, and occupancy management."*), **Live Library Status** panel pulled unauthenticated from `GET /api/public/status` (Open/Closed badge in `Asia/Kolkata`, current hours, free seats out of total, active exam-season notice if enabled, upcoming holiday if any).
- **Right Column:** Clean Login / Register tab toggle, email input, password input (min 8 chars validated server-side on register), full name (register only), inline error banner (generic *"Invalid credentials"* with lockout countdown after 5 failures), primary monochrome submit button, and a collapsed reference list of demo student/admin logins for viva evaluation.

### B. Student Dashboard (`dashboard.html`)
- **Top Bar (1 row, crisp 3-zone structure):** Left: `LibraryOS` wordmark. Center: concise single-line nav links (`Seat Map`, `Bookings`, `Rooms`, `Stats`). Right: Notification Bell with unread count, Theme Toggle, User Menu / Logout.
- **System Banner (conditional):** Appears flush beneath top bar when Admin enables Exam-Season Mode or posts an active Announcement.
- **Bento Modules:**
  1. **Live Occupancy KPIs:** 4-column flat hairline-divided strip — `Available`, `Pending Check-In`, `Occupied`, `Maintenance` + overall utilization `%`.
  2. **Active Session Countdown:** Shows current seat (`FL2-Z3-14`), live `JetBrains Mono` countdown (either 15:00 grace period or remaining session), QR/6-char check-in code input, `Check in`, `Extend +1h`, and `End early` buttons. Shows clear empty state with CTA (`Find a seat`) when no active session exists.
  3. **Floor / Zone Filter Bar:** Floor selector (`All`, `Floor 1`, `Floor 2`, `Floor 3`), Zone selector (`Z1`, `Z2`, `Z3`), time-slot picker (`Now` or upcoming slot today), toggle filters (`Power`, `Quiet`, `Favourites`), and `Find me a seat` smart suggestion button.
  4. **Interactive Seat Map:** Header shows `"Floor 2 · Zone 3 · 8 of 14 free"` left and `"updated 4s ago"` right. Groups seats cleanly by Zone with hairline dividers. Each tile displays monospace seat ID, tiny power (`⚡` SVG) and quiet (`volume-x` SVG) affordances, explicit status text/icon, favourite star toggle, and hover/focus tooltip. Clicking an available seat opens the Booking Drawer; clicking an occupied seat offers `Join waitlist` or `Report issue`.
  5. **My Bookings:** Tabbed filter (`Active`, `Upcoming`, `History`). Hairline-divided rows with seat ID, date/time (`IST`), duration, status label, and row actions (`Cancel`, `Extend`, `End early`, `Report issue`).
  6. **Group Study Rooms / Waitlist / Announcements:** Tabbed or compact Bento module displaying room cards (capacity, projector, whiteboard, member email invite input), active waitlist holds with `10:00` countdown + `Claim seat`, and current announcements.
  7. **Student Stats:** Hours studied (month & total), most-used zone, active streak (days), and strike status (`0 / 3` no-shows in last 30 days, or clear suspension notice with end date).

### C. Admin Dashboard (`admin.html`)
- **Top Bar:** Same 3-zone structure with links (`Overview`, `Seats & Issues`, `Rules & Hours`, `Audit & Export`).
- **Bento Modules:**
  1. **KPI Overview Strip:** Current Occupancy `%`, Active Sessions, Today's No-Show Rate `%`, Open Seat Issues.
  2. **Occupancy by Hour Chart:** Plain SVG bar chart (`08:00` – `22:00 IST`) highlighting peak hour.
  3. **Zone Utilization & No-Show Breakdown:** Plain SVG horizontal bar chart per floor/zone (`FL1-Z1` .. `FL3-Z3`) with tabular percentages.
  4. **Seat Issues Queue:** Open maintenance reports with seat ID, reporter, description, timestamp, and `Resolve & restore seat` button.
  5. **Library Controls:** Exam-Season Mode toggle (with rule preview + banner), Library Hours editor (per day of week), Holiday Date manager (add/delete closed dates), and Announcements composer.
  6. **Student Strikes & Suspensions:** Table showing students with active strikes (`x / 3` in 30d), suspension expiry, and `Reset strikes` action.
  7. **Audit Log & Data Export:** Filterable chronological log of every admin action (actor, action, entity, timestamp in IST), plus `Export Reservations CSV`, `Export Audit CSV`, and `Download Backup (SQL/JSON)`.

---

## 7. Imagery & Iconography

- **No decorative photography:** LibraryOS uses zero stock photos, illustrations, or hero artwork.
- **Functional inline SVG icons only:** Crisp `16px × 16px` (`stroke-width: 1.75`, `currentColor`) minimal geometric icons exclusively for affordances: power outlet, quiet zone, favourite star, check-in QR, bell, theme sun/moon, close `×`, wrench/maintenance, clock, lock, check, arrow-right, download.
- **QR Code Rendering:** Optional tiny client-side QR library (or compact server/canvas QR matrix fallback) strictly inside the Active Session Check-In drawer/modal so students can scan or type the 6-character code.

---

## 8. Motion & Interactive States

### Motion Contract
- **Duration & Easing:** `150ms ease-out` exclusively.
- **Permitted Properties:** `background-color`, `border-color`, `color`, `opacity`, and `transform` (slide-over drawer / bottom sheet translate only).
- **Prohibited:** Bouncing springs, looping pulse animations, shimmer gradients, layout-thrashing animations (`width`/`height`/`margin`).
- **Accessibility:** Full `@media (prefers-reduced-motion: reduce)` override setting transitions to `0.01ms`.

### Complete Interactive State Matrix
Every interactive component must explicitly implement all 8 states:

| State | Visual Specification |
| --- | --- |
| **Default** | Clean token fill + `1px solid var(--border-hairline)` |
| **Hover** | Fill shifts to `--bg-surface-2` (buttons/tiles) or `--action-primary-hover` |
| **Focus (`:focus-visible`)** | Crisp `2px solid var(--focus-ring)` with `2px` offset — never suppressed |
| **Active / Pressed** | Subtle border darkening + `transform: scale(0.99)` within `150ms` |
| **Disabled** | `opacity: 0.45`, `cursor: not-allowed`, hover suppressed |
| **Loading** | Flat monochrome skeleton blocks matching target geometry (no glowing shimmer) |
| **Empty** | Hairline-bounded calm message explaining state + 1 primary action button |
| **Error** | Inline hairline alert using `--status-occupied` text + explicit icon + actionable message (no `window.alert`) |

---

## 9. Component List

1. `TopBar` (3-zone navigation, theme toggle, notification bell + unread count)
2. `BannerAlert` (announcements, exam-season notice, suspension notice)
3. `KpiStrip` (4 hairline-divided tabular metric cells)
4. `SegmentedFilter` (floor/zone/time/booking status toggles)
5. `SeatTile` (monospace ID, status icon+label, power/quiet/favourite icons, hover/focus tooltip)
6. `SeatMapGrid` (zone-grouped responsive matrix with diff-only DOM patching + `updated Ns ago` indicator)
7. `BookingDrawer` (accessible slide-over desktop / bottom sheet mobile, focus trap, `Esc` to close, day timeline bar, 1h/2h/4h selector, optimistic UI + 409 rollback)
8. `DayTimeline` (horizontal block bar showing free vs. booked slots `08:00–22:00 IST`)
9. `ActiveSessionCard` (live `JetBrains Mono` countdown, QR/code check-in, extend, end early)
10. `SmartSuggestModal` (preference selectors: power, quiet, floor, duration + scored recommendation list)
11. `BookingsTable` (filterable row list with inline actions & mobile card reflow)
12. `RoomCard` (group study room capacity, projector/whiteboard icons, member email list)
13. `WaitlistPanel` (queue status + `10:00` hold countdown + Claim/Leave actions)
14. `IssueReportModal` (seat selector, category, description, submit)
15. `NotificationPopover` (bell dropdown, mark read, mark all read, 10s poll)
16. `AdminSvgCharts` (Occupancy by Hour bar chart, Zone Utilization horizontal bars, No-Show trend)
17. `ToastNotification` (non-blocking bottom-right transient confirmation/error alerts, no `alert()`)

---

## 10. Report Screenshots Checklist

Capture these views at `1280×720` (plus mobile `360×780` where noted) for the college mini-project report:

- [ ] Login screen — Light mode (showing live API status panel on left)
- [ ] Login screen — Dark mode
- [ ] Student Dashboard — Full Bento Grid populated with active seat map (`1280px`)
- [ ] Student Dashboard — Dark mode toggle active (`1280px`)
- [ ] Student Dashboard — Mobile layout with Booking Bottom Sheet open (`360px`)
- [ ] Interactive Booking Drawer with Day Timeline & duration selection (`1h`/`2h`/`4h`)
- [ ] Optimistic conflict rollback error banner (`409 Conflict` demonstration)
- [ ] Active Session Countdown with QR / 6-character Check-In dialog
- [ ] Smart Seat Suggestion ("Find me a seat") scored result
- [ ] My Bookings (Active / Upcoming / History) + Student Stats & Strike counter
- [ ] Group Study Room reservation + Waitlist 10-minute hold countdown
- [ ] Notification Centre popover with unread alerts
- [ ] Admin Dashboard — KPI strip & SVG Occupancy / Zone Utilization charts
- [ ] Admin Console — Exam-Season Mode banner + Seat Issue Resolution
- [ ] Admin Console — Student Strike Reset + Audit Log + CSV/Backup Export
