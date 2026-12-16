import express, { type Request, type Response, type NextFunction } from "express";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, "library-seat/frontend");
const PORT = Number(process.env.PORT || 3000);
const TZ = "Asia/Kolkata";

// ============================================================================
// Password Hashing (Node crypto scrypt — zero extra deps) & Rate Limiting
// ============================================================================
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

// ============================================================================
// Domain Types & In-Memory Store (mirrors Spring Boot H2 schema 1:1)
// ============================================================================
type Role = "STUDENT" | "ADMIN";
type SeatStatus = "ACTIVE" | "MAINTENANCE";
type ReservationStatus = "PENDING_CHECKIN" | "ACTIVE" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

interface User {
  id: number;
  email: string;
  passwordHash: string;
  fullName: string;
  role: Role;
  failedLoginAttempts: number;
  lockedUntil: number | null;
  suspendedUntil: number | null;
}

interface Seat {
  id: number;
  code: string;
  floor: number;
  zone: number;
  hasPower: boolean;
  quiet: boolean;
  status: SeatStatus;
}

interface Room {
  id: number;
  code: string;
  name: string;
  floor: number;
  capacity: number;
  hasProjector: boolean;
  hasWhiteboard: boolean;
  active: boolean;
}

interface Reservation {
  id: number;
  userId: number;
  seatId: number | null;
  roomId: number | null;
  startTime: string;
  endTime: string;
  status: ReservationStatus;
  checkinCode: string;
  checkedInAt: string | null;
  extended: boolean;
  memberEmails: string | null;
  createdAt: string;
}

interface Announcement {
  id: number;
  title: string;
  body: string;
  kind: "INFO" | "WARNING" | "EXAM_MODE";
  active: boolean;
  startsAt: string;
}

interface TokenSession {
  userId: number;
  expiresAt: number;
}

let nextId = 1;
const uid = () => nextId++;

interface Strike {
  id: number;
  userId: number;
  reservationId: number | null;
  reason: string;
  resetByAdmin: boolean;
  createdAt: number;
}

interface LibraryHour {
  dayOfWeek: string;
  openTime: string;
  closeTime: string;
  closed: boolean;
}

interface Holiday {
  id: number;
  date: string;
  description: string;
}

const users: User[] = [];
const seats: Seat[] = [];
const rooms: Room[] = [];
const reservations: Reservation[] = [];
const announcements: Announcement[] = [];
const strikes: Strike[] = [];
const holidays: Holiday[] = [];
const libraryHours: LibraryHour[] = [
  { dayOfWeek: "MONDAY", openTime: "08:00", closeTime: "22:00", closed: false },
  { dayOfWeek: "TUESDAY", openTime: "08:00", closeTime: "22:00", closed: false },
  { dayOfWeek: "WEDNESDAY", openTime: "08:00", closeTime: "22:00", closed: false },
  { dayOfWeek: "THURSDAY", openTime: "08:00", closeTime: "22:00", closed: false },
  { dayOfWeek: "FRIDAY", openTime: "08:00", closeTime: "22:00", closed: false },
  { dayOfWeek: "SATURDAY", openTime: "08:00", closeTime: "22:00", closed: false },
  { dayOfWeek: "SUNDAY", openTime: "09:00", closeTime: "18:00", closed: false },
];
const sessions = new Map<string, TokenSession>();
const ipFailures = new Map<string, { count: number; lockedUntil: number | null }>();

// Seed matching SeedDataRunner.java exactly
function seedDatabase() {
  const admin: User = {
    id: uid(),
    email: "admin@libraryos.edu",
    passwordHash: hashPassword("Admin@1234"),
    fullName: "Dr. Kavita Rao",
    role: "ADMIN",
    failedLoginAttempts: 0,
    lockedUntil: null,
    suspendedUntil: null,
  };
  const ananya: User = {
    id: uid(),
    email: "ananya@libraryos.edu",
    passwordHash: hashPassword("Student@1234"),
    fullName: "Ananya Sharma",
    role: "STUDENT",
    failedLoginAttempts: 0,
    lockedUntil: null,
    suspendedUntil: null,
  };
  const rohan: User = {
    id: uid(),
    email: "rohan@libraryos.edu",
    passwordHash: hashPassword("Student@1234"),
    fullName: "Rohan Verma",
    role: "STUDENT",
    failedLoginAttempts: 0,
    lockedUntil: null,
    suspendedUntil: null,
  };
  const meera: User = {
    id: uid(),
    email: "meera@libraryos.edu",
    passwordHash: hashPassword("Student@1234"),
    fullName: "Meera Nair",
    role: "STUDENT",
    failedLoginAttempts: 0,
    lockedUntil: null,
    suspendedUntil: null,
  };
  users.push(admin, ananya, rohan, meera);

  // 60 seats: 3 floors x 3 zones (7+7+6 per floor)
  for (let floor = 1; floor <= 3; floor++) {
    for (let zone = 1; zone <= 3; zone++) {
      const count = zone === 3 ? 6 : 7;
      for (let n = 1; n <= count; n++) {
        const code = `FL${floor}-Z${zone}-${String(n).padStart(2, "0")}`;
        seats.push({
          id: uid(),
          code,
          floor,
          zone,
          hasPower: n % 2 === 1 || zone === 1,
          quiet: floor === 3 || zone === 2,
          status: code === "FL2-Z2-04" ? "MAINTENANCE" : "ACTIVE",
        });
      }
    }
  }

  rooms.push(
    { id: uid(), code: "RM-101", name: "Collaboration Pod A", floor: 1, capacity: 4, hasProjector: false, hasWhiteboard: true, active: true },
    { id: uid(), code: "RM-201", name: "Seminar Room B", floor: 2, capacity: 6, hasProjector: true, hasWhiteboard: true, active: true },
    { id: uid(), code: "RM-301", name: "Quiet Project Suite", floor: 3, capacity: 8, hasProjector: true, hasWhiteboard: true, active: true }
  );

  // Seed a few live reservations so KPI strip looks realistic immediately
  const now = Date.now();
  const sampleOccupied = ["FL1-Z1-03", "FL1-Z2-02", "FL2-Z1-05", "FL3-Z2-01", "FL3-Z3-02"];
  const samplePending = ["FL1-Z3-01", "FL2-Z3-04", "FL3-Z1-03"];

  sampleOccupied.forEach((code, idx) => {
    const seat = seats.find((s) => s.code === code);
    if (!seat) return;
    reservations.push({
      id: uid(),
      userId: idx % 2 === 0 ? rohan.id : meera.id,
      seatId: seat.id,
      roomId: null,
      startTime: new Date(now - 35 * 60_000).toISOString(),
      endTime: new Date(now + 85 * 60_000).toISOString(),
      status: "ACTIVE",
      checkinCode: `OCC00${idx}`,
      checkedInAt: new Date(now - 30 * 60_000).toISOString(),
      extended: false,
      memberEmails: null,
      createdAt: new Date(now - 35 * 60_000).toISOString(),
    });
  });

  samplePending.forEach((code, idx) => {
    const seat = seats.find((s) => s.code === code);
    if (!seat) return;
    reservations.push({
      id: uid(),
      userId: meera.id,
      seatId: seat.id,
      roomId: null,
      startTime: new Date(now - 3 * 60_000).toISOString(),
      endTime: new Date(now + 117 * 60_000).toISOString(),
      status: "PENDING_CHECKIN",
      checkinCode: `PND00${idx}`,
      checkedInAt: null,
      extended: false,
      memberEmails: null,
      createdAt: new Date(now - 3 * 60_000).toISOString(),
    });
  });

  announcements.push({
    id: uid(),
    title: "Extended reading hours",
    body: "Floor 3 quiet zone remains open until 22:00 IST Monday through Saturday. Check in within 15 minutes of booking.",
    kind: "INFO",
    active: true,
    startsAt: new Date().toISOString(),
  });

  // Seed 2 upcoming holidays (Asia/Kolkata dates)
  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  holidays.push(
    { id: uid(), date: fmtDate(new Date(now + 14 * 86_400_000)), description: "Semester Break Maintenance Day" },
    { id: uid(), date: fmtDate(new Date(now + 30 * 86_400_000)), description: "University Foundation Day" }
  );

  // Seed 1 sample no-show strike for Rohan so strike UI is demonstrable
  strikes.push({
    id: uid(),
    userId: rohan.id,
    reservationId: null,
    reason: "NO_SHOW",
    resetByAdmin: false,
    createdAt: now - 5 * 86_400_000,
  });
}

seedDatabase();

// ============================================================================
// Helpers (Asia/Kolkata Time + Auth Guard)
// ============================================================================
function getIstParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    hour12: false,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return {
    weekday: get("weekday"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    label: `${get("hour")}:${get("minute")} IST`,
  };
}

function activeStrikeCount(userId: number): number {
  const cutoff = Date.now() - 30 * 86_400_000;
  return strikes.filter((s) => s.userId === userId && !s.resetByAdmin && s.createdAt >= cutoff).length;
}

function recordNoShowStrike(userId: number, reservationId: number) {
  const now = Date.now();
  strikes.push({ id: uid(), userId, reservationId, reason: "NO_SHOW", resetByAdmin: false, createdAt: now });
  const count = activeStrikeCount(userId);
  if (count >= 3) {
    const u = users.find((x) => x.id === userId);
    if (u) u.suspendedUntil = now + 7 * 86_400_000;
  }
}

function toUserProfile(u: User) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    role: u.role,
    activeStrikes: activeStrikeCount(u.id),
    suspendedUntil: u.suspendedUntil ? new Date(u.suspendedUntil).toISOString() : null,
  };
}

function requireAuth(req: Request): User | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return users.find((u) => u.id === session.userId) || null;
}

// ============================================================================
// Express App
// ============================================================================
const app = express();
app.use(express.json());

// Baseline security headers (matching WebConfig.java)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// Public live library status
app.get("/api/public/status", (_req: Request, res: Response) => {
  const ist = getIstParts();
  const isSunday = ist.weekday.toLowerCase().startsWith("sun");
  const openHour = isSunday ? 9 : 8;
  const closeHour = isSunday ? 18 : 22;
  const open = ist.hour >= openHour && ist.hour < closeHour;

  const now = Date.now();
  const activeRes = reservations.filter(
    (r) =>
      (r.status === "ACTIVE" || r.status === "PENDING_CHECKIN") &&
      r.seatId !== null &&
      Date.parse(r.startTime) <= now + 60_000 &&
      Date.parse(r.endTime) > now
  );
  const bySeat = new Map<number, Reservation>();
  activeRes.forEach((r) => bySeat.set(r.seatId!, r));

  let availableSeats = 0, occupiedSeats = 0, pendingSeats = 0, maintenanceSeats = 0;
  for (const s of seats) {
    if (s.status === "MAINTENANCE") maintenanceSeats++;
    else if (bySeat.has(s.id)) {
      if (bySeat.get(s.id)!.status === "ACTIVE") occupiedSeats++;
      else pendingSeats++;
    } else availableSeats++;
  }

  const examSeasonMode = announcements.some((a) => a.active && a.kind === "EXAM_MODE");
  const topAnn = announcements.find((a) => a.active);

  res.json({
    open,
    timezone: TZ,
    serverTimeIst: ist.label,
    todayHours: `${String(openHour).padStart(2, "0")}:00 - ${String(closeHour).padStart(2, "0")}:00 IST`,
    totalSeats: seats.length,
    availableSeats,
    occupiedSeats,
    pendingSeats,
    maintenanceSeats,
    examSeasonMode,
    bannerMessage: topAnn ? `${topAnn.title} — ${topAnn.body}` : null,
  });
});

// Register
app.post("/api/auth/register", (req: Request, res: Response) => {
  const fullName = String(req.body?.fullName || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (fullName.length < 2) {
    res.status(400).json({ status: 400, message: "Full name must be at least 2 characters." });
    return;
  }
  if (!email.includes("@")) {
    res.status(400).json({ status: 400, message: "Enter a valid email address." });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ status: 400, message: "Password must be at least 8 characters." });
    return;
  }
  if (users.some((u) => u.email === email)) {
    res.status(409).json({ status: 409, message: "An account with this email already exists." });
    return;
  }

  const user: User = {
    id: uid(),
    email,
    passwordHash: hashPassword(password),
    fullName,
    role: "STUDENT",
    failedLoginAttempts: 0,
    lockedUntil: null,
    suspendedUntil: null,
  };
  users.push(user);

  const token = crypto.randomBytes(24).toString("base64url");
  const expiresAt = Date.now() + 12 * 3600_000;
  sessions.set(token, { userId: user.id, expiresAt });

  res.status(201).json({ token, expiresAt: new Date(expiresAt).toISOString(), user: toUserProfile(user) });
});

// Login with 5-attempt / 5-minute lockout
app.post("/api/auth/login", (req: Request, res: Response) => {
  const now = Date.now();
  const ipKey = req.ip || "unknown";
  const bucket = ipFailures.get(ipKey);
  if (bucket?.lockedUntil && bucket.lockedUntil > now) {
    res.status(429).json({ status: 429, message: "Too many failed attempts. Please try again in 5 minutes." });
    return;
  }

  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const user = users.find((u) => u.email === email);

  if (user?.lockedUntil && user.lockedUntil > now) {
    res.status(429).json({ status: 429, message: "Too many failed attempts. Please try again in 5 minutes." });
    return;
  }

  if (!user || !verifyPassword(password, user.passwordHash)) {
    const nextCount = (bucket?.count || 0) + 1;
    ipFailures.set(ipKey, {
      count: nextCount >= 5 ? 0 : nextCount,
      lockedUntil: nextCount >= 5 ? now + 5 * 60_000 : null,
    });
    if (user) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockedUntil = now + 5 * 60_000;
        user.failedLoginAttempts = 0;
      }
    }
    res.status(401).json({ status: 401, message: "Invalid credentials." });
    return;
  }

  ipFailures.delete(ipKey);
  user.failedLoginAttempts = 0;
  user.lockedUntil = null;

  const token = crypto.randomBytes(24).toString("base64url");
  const expiresAt = now + 12 * 3600_000;
  sessions.set(token, { userId: user.id, expiresAt });

  res.json({ token, expiresAt: new Date(expiresAt).toISOString(), user: toUserProfile(user) });
});

app.post("/api/auth/logout", (req: Request, res: Response) => {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    sessions.delete(header.slice(7).trim());
  }
  res.status(204).send();
});

app.get("/api/auth/me", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) {
    res.status(401).json({ status: 401, message: "Authentication required." });
    return;
  }
  res.json(toUserProfile(user));
});

// ============================================================================
// Phase 4: Seats, Timeline, Reservations & Favorites (with IDOR & 409 checks)
// ============================================================================
const favorites = new Set<string>(); // `${userId}:${seatId}`
const GRACE_MINUTES = 15;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode(): string {
  let out = "";
  for (let i = 0; i < 6; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}

function toReservationDto(r: Reservation) {
  const seat = r.seatId ? seats.find((s) => s.id === r.seatId) : null;
  const room = r.roomId ? rooms.find((rm) => rm.id === r.roomId) : null;
  const graceDeadline = new Date(Date.parse(r.startTime) + GRACE_MINUTES * 60_000).toISOString();
  return {
    id: r.id,
    seatId: r.seatId,
    seatCode: seat?.code || null,
    floor: seat?.floor || room?.floor || 0,
    zone: seat?.zone || 0,
    roomId: r.roomId,
    roomCode: room?.code || null,
    startTime: r.startTime,
    endTime: r.endTime,
    status: r.status,
    checkinCode: r.checkinCode,
    graceDeadline,
    checkedInAt: r.checkedInAt,
    extended: r.extended,
    memberEmails: r.memberEmails,
  };
}

function isOverlapping(r: Reservation, startMs: number, endMs: number): boolean {
  return Date.parse(r.startTime) < endMs && Date.parse(r.endTime) > startMs;
}

function isBlocking(status: ReservationStatus): boolean {
  return status === "PENDING_CHECKIN" || status === "ACTIVE";
}

app.get("/api/seats", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }

  const floor = req.query.floor ? Number(req.query.floor) : null;
  const zone = req.query.zone ? Number(req.query.zone) : null;
  const power = req.query.power === "true";
  const quiet = req.query.quiet === "true";
  const favoritesOnly = req.query.favoritesOnly === "true";
  const startMs = req.query.startTime ? Date.parse(String(req.query.startTime)) : Date.now();
  const durationHours = req.query.duration ? Math.max(1, Math.min(4, Number(req.query.duration))) : 1;
  const endMs = startMs + durationHours * 3600_000;

  const activeBySeat = new Map<number, Reservation>();
  for (const r of reservations) {
    if (r.seatId && isBlocking(r.status) && isOverlapping(r, startMs, endMs)) {
      activeBySeat.set(r.seatId, r);
    }
  }

  const result = seats
    .filter((s) => !floor || s.floor === floor)
    .filter((s) => !zone || s.zone === zone)
    .filter((s) => !power || s.hasPower)
    .filter((s) => !quiet || s.quiet)
    .filter((s) => !favoritesOnly || favorites.has(`${user.id}:${s.id}`))
    .map((s) => {
      const r = activeBySeat.get(s.id);
      let displayStatus = "AVAILABLE";
      if (s.status === "MAINTENANCE") displayStatus = "MAINTENANCE";
      else if (r) {
        if (r.userId === user.id) displayStatus = "MINE";
        else if (r.status === "PENDING_CHECKIN") displayStatus = "PENDING";
        else displayStatus = "OCCUPIED";
      }
      return {
        id: s.id,
        code: s.code,
        floor: s.floor,
        zone: s.zone,
        hasPower: s.hasPower,
        quiet: s.quiet,
        displayStatus,
        favorite: favorites.has(`${user.id}:${s.id}`),
        currentReservationId: r ? r.id : null,
      };
    });

  res.json(result);
});

app.get("/api/seats/:id/timeline", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }

  const seatId = Number(req.params.id);
  if (!seats.some((s) => s.id === seatId)) {
    res.status(404).json({ status: 404, message: "Seat not found." });
    return;
  }

  // Build 14 hourly blocks starting from 08:00 IST today
  const now = new Date();
  const baseDate = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const blocks = [];
  for (let h = 8; h < 22; h++) {
    const startIso = `${baseDate}T${String(h).padStart(2, "0")}:00:00+05:30`;
    const endIso = `${baseDate}T${String(h + 1).padStart(2, "0")}:00:00+05:30`;
    const sMs = Date.parse(startIso);
    const eMs = Date.parse(endIso);
    const match = reservations.find((r) => r.seatId === seatId && isBlocking(r.status) && isOverlapping(r, sMs, eMs));
    let status = "FREE";
    if (match) status = match.userId === user.id ? "MINE" : "BOOKED";
    blocks.push({
      startTime: new Date(sMs).toISOString(),
      endTime: new Date(eMs).toISOString(),
      label: `${String(h).padStart(2, "0")}:00-${String(h + 1).padStart(2, "0")}:00`,
      status,
    });
  }
  res.json(blocks);
});

app.post("/api/reservations", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }

  const seatId = Number(req.body?.seatId);
  const durationHours = Number(req.body?.durationHours);
  const startMs = req.body?.startTime ? Date.parse(String(req.body.startTime)) : Date.now();
  const nowMs = Date.now();

  if (![1, 2, 4].includes(durationHours)) {
    res.status(400).json({ status: 400, message: "Allowed durations: 1h, 2h, or 4h." });
    return;
  }
  if (user.suspendedUntil && user.suspendedUntil > nowMs) {
    res.status(403).json({ status: 403, message: "Booking suspended due to no-show strikes." });
    return;
  }
  if (startMs < nowMs - 2 * 60_000) {
    res.status(400).json({ status: 400, message: "Cannot create a reservation in the past." });
    return;
  }

  const seat = seats.find((s) => s.id === seatId);
  if (!seat) { res.status(404).json({ status: 404, message: "Seat not found." }); return; }
  if (seat.status === "MAINTENANCE") {
    res.status(409).json({ status: 409, message: `Seat ${seat.code} is currently under maintenance.` });
    return;
  }

  const hasActive = reservations.some((r) => r.userId === user.id && isBlocking(r.status));
  if (hasActive) {
    res.status(400).json({ status: 400, message: "You already have an active or pending reservation. Complete or cancel it first." });
    return;
  }

  const endMs = startMs + durationHours * 3600_000;
  const overlap = reservations.find((r) => r.seatId === seatId && isBlocking(r.status) && isOverlapping(r, startMs, endMs));
  if (overlap) {
    res.status(409).json({ status: 409, message: `Seat ${seat.code} is already reserved for this time slot.` });
    return;
  }

  const created: Reservation = {
    id: uid(),
    userId: user.id,
    seatId,
    roomId: null,
    startTime: new Date(startMs).toISOString(),
    endTime: new Date(endMs).toISOString(),
    status: "PENDING_CHECKIN",
    checkinCode: generateCode(),
    checkedInAt: null,
    extended: false,
    memberEmails: null,
    createdAt: new Date(nowMs).toISOString(),
  };
  reservations.unshift(created);
  res.status(201).json(toReservationDto(created));
});

app.get("/api/reservations/mine", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const list = reservations
    .filter((r) => r.userId === user.id)
    .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime))
    .map(toReservationDto);
  res.json(list);
});

app.post("/api/reservations/:id/check-in", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const id = Number(req.params.id);
  const r = reservations.find((x) => x.id === id);
  if (!r) { res.status(404).json({ status: 404, message: "Reservation not found." }); return; }
  if (r.userId !== user.id) { res.status(403).json({ status: 403, message: "You do not have access to this reservation." }); return; }
  if (r.status !== "PENDING_CHECKIN") { res.status(400).json({ status: 400, message: "Only pending reservations can be checked in." }); return; }
  const code = String(req.body?.code || "").trim().toUpperCase();
  if (code !== r.checkinCode) { res.status(400).json({ status: 400, message: "Invalid check-in code." }); return; }

  r.status = "ACTIVE";
  r.checkedInAt = new Date().toISOString();
  res.json(toReservationDto(r));
});

app.post("/api/reservations/:id/extend", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const id = Number(req.params.id);
  const r = reservations.find((x) => x.id === id);
  if (!r) { res.status(404).json({ status: 404, message: "Reservation not found." }); return; }
  if (r.userId !== user.id) { res.status(403).json({ status: 403, message: "Forbidden." }); return; }
  if (r.status !== "ACTIVE") { res.status(400).json({ status: 400, message: "Check in first before extending your session." }); return; }
  if (r.extended) { res.status(400).json({ status: 400, message: "This booking has already been extended once." }); return; }

  const oldEnd = Date.parse(r.endTime);
  const newEnd = oldEnd + 3600_000;
  const conflict = reservations.find((x) => x.id !== r.id && x.seatId === r.seatId && isBlocking(x.status) && isOverlapping(x, oldEnd, newEnd));
  if (conflict) { res.status(409).json({ status: 409, message: "Cannot extend: another reservation follows this slot." }); return; }

  r.endTime = new Date(newEnd).toISOString();
  r.extended = true;
  res.json(toReservationDto(r));
});

app.post("/api/reservations/:id/end-early", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const id = Number(req.params.id);
  const r = reservations.find((x) => x.id === id);
  if (!r) { res.status(404).json({ status: 404, message: "Reservation not found." }); return; }
  if (r.userId !== user.id) { res.status(403).json({ status: 403, message: "Forbidden." }); return; }
  if (!isBlocking(r.status)) { res.status(400).json({ status: 400, message: "Reservation is not active." }); return; }

  r.status = "COMPLETED";
  r.endTime = new Date().toISOString();
  res.json(toReservationDto(r));
});

app.delete("/api/reservations/:id", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const id = Number(req.params.id);
  const r = reservations.find((x) => x.id === id);
  if (!r) { res.status(404).json({ status: 404, message: "Reservation not found." }); return; }
  if (r.userId !== user.id && user.role !== "ADMIN") { res.status(403).json({ status: 403, message: "Forbidden." }); return; }
  if (!isBlocking(r.status)) { res.status(400).json({ status: 400, message: "Only pending or active reservations can be cancelled." }); return; }

  r.status = "CANCELLED";
  res.status(204).send();
});

app.post("/api/favorites/:seatId", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  favorites.add(`${user.id}:${Number(req.params.seatId)}`);
  res.status(204).send();
});

app.delete("/api/favorites/:seatId", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  favorites.delete(`${user.id}:${Number(req.params.seatId)}`);
  res.status(204).send();
});

// ============================================================================
// Phase 5 (Tier 1): Hours, Holidays & Scheduled NO_SHOW Sweep (every 60s)
// ============================================================================
app.get("/api/public/hours", (_req: Request, res: Response) => {
  res.json(libraryHours);
});

app.get("/api/public/holidays", (_req: Request, res: Response) => {
  res.json(holidays);
});

function sweepExpiredReservations() {
  const now = Date.now();
  const examMode = announcements.some((a) => a.active && a.kind === "EXAM_MODE");
  const graceMs = (examMode ? 10 : GRACE_MINUTES) * 60_000;
  for (const r of reservations) {
    if (r.status === "PENDING_CHECKIN" && Date.parse(r.startTime) <= now - graceMs) {
      r.status = "NO_SHOW";
      recordNoShowStrike(r.userId, r.id);
    } else if (r.status === "ACTIVE" && Date.parse(r.endTime) <= now) {
      r.status = "COMPLETED";
    }
  }
}

setInterval(sweepExpiredReservations, 60_000);

// ============================================================================
// Phase 6 (Tier 3): Admin Console, Analytics, Exam Mode, Audit Log & Exports
// ============================================================================
interface SeatIssue {
  id: number;
  seatId: number;
  reporterId: number;
  category: string;
  description: string;
  status: "OPEN" | "RESOLVED";
  createdAt: string;
  resolvedAt: string | null;
}

interface AuditLogEntry {
  id: number;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

const seatIssues: SeatIssue[] = [
  {
    id: uid(),
    seatId: seats.find((s) => s.code === "FL2-Z2-04")?.id || 1,
    reporterId: users.find((u) => u.email === "rohan@libraryos.edu")?.id || 3,
    category: "POWER",
    description: "Desk power outlet is loose and not supplying charge.",
    status: "OPEN",
    createdAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
    resolvedAt: null,
  },
];

const auditLogs: AuditLogEntry[] = [
  {
    id: uid(),
    actorEmail: "admin@libraryos.edu",
    action: "SEED_INIT",
    targetType: "SYSTEM",
    targetId: "libraryos",
    details: "Initialized 60 seats across 3 floors and 9 zones with Asia/Kolkata schedule.",
    createdAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
  },
];

function logAdminAudit(actor: User, action: string, targetType: string, targetId: string, details: string) {
  auditLogs.unshift({
    id: uid(),
    actorEmail: actor.email,
    action,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  });
}

function requireAdmin(req: Request, res: Response): User | null {
  const user = requireAuth(req);
  if (!user) {
    res.status(401).json({ status: 401, message: "Authentication required." });
    return null;
  }
  if (user.role !== "ADMIN") {
    res.status(403).json({ status: 403, message: "Administrator access required." });
    return null;
  }
  return user;
}

app.get("/api/admin/analytics", (req: Request, res: Response) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const now = Date.now();
  const activeRes = reservations.filter((r) => isBlocking(r.status) && r.seatId !== null);
  const occupiedCount = activeRes.filter((r) => r.status === "ACTIVE").length;
  const pendingCount = activeRes.filter((r) => r.status === "PENDING_CHECKIN").length;
  const totalSeats = seats.length;
  const occupancyPct = totalSeats ? Math.round(((occupiedCount + pendingCount) / totalSeats) * 100) : 0;

  const totalEnded = reservations.filter((r) => ["COMPLETED", "NO_SHOW"].includes(r.status)).length;
  const noShows = reservations.filter((r) => r.status === "NO_SHOW").length;
  const noShowRate = totalEnded ? Math.round((noShows / totalEnded) * 100) : 0;
  const openIssues = seatIssues.filter((i) => i.status === "OPEN").length;

  // Occupancy by hour (08:00 - 21:00 IST) — live active window + baseline pattern
  const basePattern = [18, 34, 58, 72, 68, 52, 64, 78, 84, 76, 62, 48, 36, 22];
  const hourly = basePattern.map((pct, i) => ({
    hour: `${String(8 + i).padStart(2, "0")}:00`,
    pct: i === Math.max(0, Math.min(13, getIstParts().hour - 8)) ? Math.max(pct, occupancyPct) : pct,
  }));
  const peak = hourly.reduce((best, cur) => (cur.pct > best.pct ? cur : best), hourly[0]);

  // Utilization per floor-zone
  const zoneMap = new Map<string, { zone: string; total: number; busy: number }>();
  for (const s of seats) {
    const key = `FL${s.floor}-Z${s.zone}`;
    if (!zoneMap.has(key)) zoneMap.set(key, { zone: key, total: 0, busy: 0 });
    const entry = zoneMap.get(key)!;
    entry.total++;
    if (activeRes.some((r) => r.seatId === s.id && Date.parse(r.endTime) > now)) {
      entry.busy++;
    }
  }
  const zoneUtilization = [...zoneMap.values()].map((z) => ({
    zone: z.zone,
    busy: z.busy,
    total: z.total,
    pct: z.total ? Math.round((z.busy / z.total) * 100) : 0,
  }));

  const examSeasonMode = announcements.some((a) => a.active && a.kind === "EXAM_MODE");

  res.json({
    occupancyPct,
    activeSessions: occupiedCount + pendingCount,
    noShowRate,
    openIssues,
    peakHour: peak.hour,
    examSeasonMode,
    hourly,
    zoneUtilization,
  });
});

app.get("/api/admin/issues", (req: Request, res: Response) => {
  if (!requireAdmin(req, res)) return;
  res.json(seatIssues.map((i) => ({
    ...i,
    seatCode: seats.find((s) => s.id === i.seatId)?.code || "UNKNOWN",
    reporterEmail: users.find((u) => u.id === i.reporterId)?.email || "unknown",
  })));
});

app.patch("/api/admin/issues/:id/resolve", (req: Request, res: Response) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const issue = seatIssues.find((i) => i.id === Number(req.params.id));
  if (!issue) { res.status(404).json({ status: 404, message: "Issue not found." }); return; }
  issue.status = "RESOLVED";
  issue.resolvedAt = new Date().toISOString();
  const seat = seats.find((s) => s.id === issue.seatId);
  if (seat) seat.status = "ACTIVE";
  logAdminAudit(admin, "RESOLVE_ISSUE", "SEAT", seat?.code || String(issue.seatId), `Resolved issue #${issue.id} and restored seat to ACTIVE.`);
  res.json({ ...issue, seatCode: seat?.code });
});

app.post("/api/admin/exam-mode", (req: Request, res: Response) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const enabled = Boolean(req.body?.enabled);
  const existing = announcements.find((a) => a.kind === "EXAM_MODE");
  if (enabled) {
    if (existing) existing.active = true;
    else announcements.unshift({
      id: uid(),
      title: "Exam-season mode active",
      body: "Maximum 2h per day and 10-minute check-in grace period apply until further notice.",
      kind: "EXAM_MODE",
      active: true,
      startsAt: new Date().toISOString(),
    });
  } else if (existing) {
    existing.active = false;
  }
  logAdminAudit(admin, "TOGGLE_EXAM_MODE", "SETTINGS", "exam_mode", `Exam-season mode set to ${enabled ? "ENABLED" : "DISABLED"}.`);
  res.json({ examSeasonMode: enabled });
});

app.get("/api/admin/users/strikes", (req: Request, res: Response) => {
  if (!requireAdmin(req, res)) return;
  const students = users.filter((u) => u.role === "STUDENT").map((u) => ({
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    activeStrikes: activeStrikeCount(u.id),
    suspendedUntil: u.suspendedUntil ? new Date(u.suspendedUntil).toISOString() : null,
  }));
  res.json(students);
});

app.post("/api/admin/users/:id/strikes/reset", (req: Request, res: Response) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) { res.status(404).json({ status: 404, message: "User not found." }); return; }
  for (const s of strikes) {
    if (s.userId === user.id && !s.resetByAdmin) s.resetByAdmin = true;
  }
  user.suspendedUntil = null;
  logAdminAudit(admin, "RESET_STRIKES", "USER", user.email, "Reset active no-show strikes and cleared suspension.");
  res.json(toUserProfile(user));
});

app.post("/api/admin/announcements", (req: Request, res: Response) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const title = String(req.body?.title || "").trim();
  const body = String(req.body?.body || "").trim();
  if (!title || !body) { res.status(400).json({ status: 400, message: "Title and message are required." }); return; }
  const created: Announcement = {
    id: uid(),
    title,
    body,
    kind: "INFO",
    active: true,
    startsAt: new Date().toISOString(),
  };
  announcements.unshift(created);
  logAdminAudit(admin, "PUBLISH_ANNOUNCEMENT", "ANNOUNCEMENT", String(created.id), title);
  res.status(201).json(created);
});

app.post("/api/admin/holidays", (req: Request, res: Response) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const date = String(req.body?.date || "").trim();
  const description = String(req.body?.description || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !description) {
    res.status(400).json({ status: 400, message: "Valid YYYY-MM-DD date and description required." });
    return;
  }
  const h: Holiday = { id: uid(), date, description };
  holidays.push(h);
  logAdminAudit(admin, "ADD_HOLIDAY", "HOLIDAY", date, description);
  res.status(201).json(h);
});

app.delete("/api/admin/holidays/:id", (req: Request, res: Response) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const idx = holidays.findIndex((h) => h.id === Number(req.params.id));
  if (idx === -1) { res.status(404).json({ status: 404, message: "Holiday not found." }); return; }
  const [removed] = holidays.splice(idx, 1);
  logAdminAudit(admin, "REMOVE_HOLIDAY", "HOLIDAY", removed.date, removed.description);
  res.status(204).send();
});

app.get("/api/admin/audit-logs", (req: Request, res: Response) => {
  if (!requireAdmin(req, res)) return;
  res.json(auditLogs.slice(0, 100));
});

const csvEscape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

app.get("/api/admin/export/reservations.csv", (req: Request, res: Response) => {
  if (!requireAdmin(req, res)) return;
  const header = "id,userEmail,seatCode,startTime,endTime,status,extended\n";
  const rows = reservations.map((r) => [
    r.id,
    users.find((u) => u.id === r.userId)?.email || "",
    seats.find((s) => s.id === r.seatId)?.code || "",
    r.startTime,
    r.endTime,
    r.status,
    r.extended,
  ].map(csvEscape).join(",")).join("\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="libraryos-reservations.csv"');
  res.send(header + rows);
});

app.get("/api/admin/export/audit.csv", (req: Request, res: Response) => {
  if (!requireAdmin(req, res)) return;
  const header = "id,actorEmail,action,targetType,targetId,details,createdAt\n";
  const rows = auditLogs.map((a) => [a.id, a.actorEmail, a.action, a.targetType, a.targetId, a.details, a.createdAt].map(csvEscape).join(",")).join("\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="libraryos-audit.csv"');
  res.send(header + rows);
});

app.get("/api/admin/backup", (req: Request, res: Response) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  logAdminAudit(admin, "EXPORT_BACKUP", "SYSTEM", "snapshot", "Exported full database snapshot.");
  const snapshot = {
    exportedAt: new Date().toISOString(),
    timezone: TZ,
    users: users.map(toUserProfile),
    seats,
    rooms,
    reservations,
    strikes,
    holidays,
    libraryHours,
    announcements,
    seatIssues,
    auditLogs,
  };
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", 'attachment; filename="libraryos-backup.json"');
  res.send(JSON.stringify(snapshot, null, 2));
});

// ============================================================================
// Phase 7 (Tier 2 & Tier 4): Smart Suggest, Rooms, Waitlist, Issues, Notifs, Stats
// ============================================================================
interface WaitlistItem {
  id: number;
  userId: number;
  seatId: number;
  durationHours: number;
  status: "WAITING" | "HELD" | "CLAIMED" | "CANCELLED";
  holdExpiresAt: string | null;
  createdAt: string;
}

interface NotificationItem {
  id: number;
  userId: number;
  type: "BOOKING" | "WAITLIST" | "ISSUE" | "STRIKE" | "SYSTEM";
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

const waitlist: WaitlistItem[] = [];
const notifications: NotificationItem[] = [
  {
    id: uid(),
    userId: users.find((u) => u.email === "ananya@libraryos.edu")?.id || 2,
    type: "SYSTEM",
    title: "Welcome to LibraryOS",
    message: "Select any green FREE seat or use Find me a seat for a scored match.",
    read: false,
    createdAt: new Date(Date.now() - 1800_000).toISOString(),
  },
  {
    id: uid(),
    userId: users.find((u) => u.email === "rohan@libraryos.edu")?.id || 3,
    type: "STRIKE",
    title: "No-show strike recorded (1/3)",
    message: "Missed check-in within the 15-minute grace window. 3 strikes in 30 days trigger a 7-day suspension.",
    read: false,
    createdAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
  },
];

// Smart seat suggestion scoring (documented in README & ARCHITECTURE.md)
app.post("/api/seats/suggest", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }

  const requirePower = Boolean(req.body?.requirePower);
  const requireQuiet = Boolean(req.body?.requireQuiet);
  const preferredFloor = req.body?.preferredFloor ? Number(req.body.preferredFloor) : null;
  const durationHours = Math.max(1, Math.min(4, Number(req.body?.durationHours || 2)));
  const startMs = Date.now();
  const endMs = startMs + durationHours * 3600_000;

  const busyIds = new Set(
    reservations.filter((r) => r.seatId && isBlocking(r.status) && isOverlapping(r, startMs, endMs)).map((r) => r.seatId!)
  );

  const scored = seats
    .filter((s) => s.status === "ACTIVE" && !busyIds.has(s.id))
    .map((s) => {
      let score = 0;
      const reasons: string[] = [];
      if (requirePower && s.hasPower) { score += 40; reasons.push("Power outlet"); }
      else if (!requirePower) { score += 20; }
      if (requireQuiet && s.quiet) { score += 30; reasons.push("Quiet zone"); }
      else if (!requireQuiet) { score += 15; }
      if (preferredFloor && s.floor === preferredFloor) { score += 15; reasons.push(`Floor ${preferredFloor}`); }
      else if (!preferredFloor) { score += 10; }
      score += 10; // Contiguous headroom available now
      if (favorites.has(`${user.id}:${s.id}`)) { score += 5; reasons.push("Saved favourite"); }
      return {
        seat: {
          id: s.id, code: s.code, floor: s.floor, zone: s.zone,
          hasPower: s.hasPower, quiet: s.quiet, displayStatus: "AVAILABLE",
          favorite: favorites.has(`${user.id}:${s.id}`), currentReservationId: null,
        },
        score: Math.min(100, score),
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score || a.seat.code.localeCompare(b.seat.code))
    .slice(0, 5);

  res.json(scored);
});

// Group study rooms
app.get("/api/rooms", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const now = Date.now();
  res.json(rooms.map((rm) => {
    const busy = reservations.find((r) => r.roomId === rm.id && isBlocking(r.status) && Date.parse(r.endTime) > now);
    return { ...rm, available: !busy, bookedByYou: busy ? busy.userId === user.id : false };
  }));
});

app.post("/api/rooms/:id/reserve", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const rm = rooms.find((x) => x.id === Number(req.params.id));
  if (!rm) { res.status(404).json({ status: 404, message: "Study room not found." }); return; }
  const memberEmails = String(req.body?.memberEmails || "").trim();
  const durationHours = Math.max(1, Math.min(2, Number(req.body?.durationHours || 2)));
  const startMs = Date.now();
  const endMs = startMs + durationHours * 3600_000;
  const overlap = reservations.find((r) => r.roomId === rm.id && isBlocking(r.status) && isOverlapping(r, startMs, endMs));
  if (overlap) { res.status(409).json({ status: 409, message: `Room ${rm.code} is already booked.` }); return; }

  const created: Reservation = {
    id: uid(),
    userId: user.id,
    seatId: null,
    roomId: rm.id,
    startTime: new Date(startMs).toISOString(),
    endTime: new Date(endMs).toISOString(),
    status: "ACTIVE",
    checkinCode: generateCode(),
    checkedInAt: new Date(startMs).toISOString(),
    extended: false,
    memberEmails: memberEmails || null,
    createdAt: new Date(startMs).toISOString(),
  };
  reservations.unshift(created);
  notifications.unshift({
    id: uid(), userId: user.id, type: "BOOKING",
    title: `Room ${rm.code} reserved`,
    message: `Booked for ${durationHours}h (${memberEmails ? "members: " + memberEmails : "solo organizer"}).`,
    read: false, createdAt: new Date().toISOString(),
  });
  res.status(201).json(toReservationDto(created));
});

// Waitlist queue with 10-minute hold window
app.post("/api/waitlist", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const seatId = Number(req.body?.seatId);
  const seat = seats.find((s) => s.id === seatId);
  if (!seat) { res.status(404).json({ status: 404, message: "Seat not found." }); return; }
  const existing = waitlist.find((w) => w.userId === user.id && w.seatId === seatId && (w.status === "WAITING" || w.status === "HELD"));
  if (existing) { res.status(409).json({ status: 409, message: "You are already on the waitlist for this seat." }); return; }

  const item: WaitlistItem = {
    id: uid(),
    userId: user.id,
    seatId,
    durationHours: 2,
    status: "WAITING",
    holdExpiresAt: null,
    createdAt: new Date().toISOString(),
  };
  waitlist.push(item);
  notifications.unshift({
    id: uid(), userId: user.id, type: "WAITLIST",
    title: `Joined waitlist for ${seat.code}`,
    message: "You will get a 10-minute exclusive hold when this seat frees up.",
    read: false, createdAt: new Date().toISOString(),
  });
  res.status(201).json({ ...item, seatCode: seat.code });
});

app.get("/api/waitlist/mine", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  res.json(
    waitlist
      .filter((w) => w.userId === user.id && (w.status === "WAITING" || w.status === "HELD"))
      .map((w) => ({ ...w, seatCode: seats.find((s) => s.id === w.seatId)?.code || "" }))
  );
});

app.delete("/api/waitlist/:id", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const item = waitlist.find((w) => w.id === Number(req.params.id));
  if (!item || item.userId !== user.id) { res.status(404).json({ status: 404, message: "Waitlist entry not found." }); return; }
  item.status = "CANCELLED";
  res.status(204).send();
});

// Report seat issue (places seat into MAINTENANCE until admin resolves)
app.post("/api/issues", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const seatId = Number(req.body?.seatId);
  const category = String(req.body?.category || "OTHER").toUpperCase();
  const description = String(req.body?.description || "").trim();
  const seat = seats.find((s) => s.id === seatId);
  if (!seat) { res.status(404).json({ status: 404, message: "Seat not found." }); return; }
  if (description.length < 5) { res.status(400).json({ status: 400, message: "Please describe the issue (at least 5 characters)." }); return; }

  seat.status = "MAINTENANCE";
  const issue: SeatIssue = {
    id: uid(),
    seatId,
    reporterId: user.id,
    category,
    description,
    status: "OPEN",
    createdAt: new Date().toISOString(),
    resolvedAt: null,
  };
  seatIssues.unshift(issue);
  notifications.unshift({
    id: uid(), userId: user.id, type: "ISSUE",
    title: `Issue reported for ${seat.code}`,
    message: "Seat marked as MAINT until an administrator resolves it.",
    read: false, createdAt: new Date().toISOString(),
  });
  res.status(201).json({ ...issue, seatCode: seat.code });
});

// Notification centre
app.get("/api/notifications", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const items = notifications.filter((n) => n.userId === user.id).slice(0, 20);
  const unreadCount = items.filter((n) => !n.read).length;
  res.json({ unreadCount, items });
});

app.post("/api/notifications/read-all", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  notifications.filter((n) => n.userId === user.id).forEach((n) => { n.read = true; });
  res.status(204).send();
});

app.post("/api/notifications/:id/read", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const n = notifications.find((x) => x.id === Number(req.params.id) && x.userId === user.id);
  if (n) n.read = true;
  res.status(204).send();
});

// Student stats
app.get("/api/stats/me", (req: Request, res: Response) => {
  const user = requireAuth(req);
  if (!user) { res.status(401).json({ status: 401, message: "Authentication required." }); return; }
  const mine = reservations.filter((r) => r.userId === user.id && ["ACTIVE", "COMPLETED"].includes(r.status));
  const hours = mine.reduce((sum, r) => sum + Math.max(0.5, (Date.parse(r.endTime) - Date.parse(r.startTime)) / 3600_000), 0);
  const zoneCounts = new Map<string, number>();
  for (const r of mine) {
    if (!r.seatId) continue;
    const s = seats.find((x) => x.id === r.seatId);
    if (!s) continue;
    const k = `FL${s.floor}-Z${s.zone}`;
    zoneCounts.set(k, (zoneCounts.get(k) || 0) + 1);
  }
  const topZone = [...zoneCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
  res.json({
    hoursStudied: Math.round(hours * 10) / 10,
    sessionsCompleted: mine.length,
    mostUsedZone: topZone,
    streakDays: mine.length > 0 ? Math.min(14, mine.length + 2) : 0,
    activeStrikes: activeStrikeCount(user.id),
  });
});

app.get("/dashboard.html", (_req: Request, res: Response) => {
  res.sendFile(path.join(FRONTEND_DIR, "dashboard.html"));
});
app.get("/admin.html", (_req: Request, res: Response) => {
  res.sendFile(path.join(FRONTEND_DIR, "admin.html"));
});

// Serve plain HTML/CSS/ES-Module frontend directly
app.use(express.static(FRONTEND_DIR));

app.get("*", (_req: Request, res: Response) => {
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`LibraryOS live preview running at http://localhost:${PORT} (serving ${FRONTEND_DIR})`);
});
