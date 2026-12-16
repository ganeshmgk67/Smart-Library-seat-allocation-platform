/**
 * LibraryOS Student Dashboard Controller (dashboard.html)
 * Wires live KPIs, Active Session countdown, Floor/Zone/Amenity filters,
 * diff-polling seat map (paused when tab hidden), and My Bookings.
 */

import {
  apiFetch,
  clearSession,
  formatIstDateTime,
  formatIstTime,
  getCurrentUser,
  getToken,
  initTheme,
  showToast,
} from "./api.js";
import { renderSeatMap } from "./seatmap.js";
import { initDrawer, openDrawer } from "./drawer.js";
import { initNotifications, refreshNotifications } from "./notifications.js";

const filters = {
  floor: null,
  zone: null,
  power: false,
  quiet: false,
  favoritesOnly: false,
};

let bookingTab = "active";
let allBookings = [];
let lastPollAt = null;
let activeBooking = null;

document.addEventListener("DOMContentLoaded", async () => {
  if (!getToken() || !getCurrentUser()) {
    window.location.href = "./";
    return;
  }

  initTheme(document.getElementById("theme-toggle"));
  initDrawer({ onBooked: refreshAll });
  initNotifications();

  const user = getCurrentUser();
  document.getElementById("user-label").textContent = user.fullName;
  if (user.role === "ADMIN") {
    document.getElementById("admin-nav-link").classList.remove("hidden");
  }

  document.getElementById("logout-btn").addEventListener("click", async () => {
    try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch {}
    clearSession();
    window.location.href = "./";
  });

  document.getElementById("smart-suggest-btn").addEventListener("click", async () => {
    try {
      const results = await apiFetch("/api/seats/suggest", {
        method: "POST",
        body: {
          requirePower: filters.power,
          requireQuiet: filters.quiet,
          preferredFloor: filters.floor,
          durationHours: 2,
        },
      });
      if (!results.length) {
        showToast("No matching seats available right now.", "error");
        return;
      }
      const best = results[0];
      showToast(`Top match: ${best.seat.code} (score ${best.score}/100${best.reasons.length ? " · " + best.reasons.join(", ") : ""})`);
      openDrawer(best.seat);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  wireFilters();
  wireBookingTabs();
  await refreshAll();

  // Poll every 6s; pause when tab is hidden
  setInterval(() => {
    if (!document.hidden) refreshAll();
  }, 6000);

  // Tick countdown & "updated Ns ago" every 1s
  setInterval(() => {
    updateAgeCaption();
    renderCountdown();
  }, 1000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshAll();
  });
});

function wireFilters() {
  document.querySelectorAll("[data-floor]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.getAttribute("data-floor");
      filters.floor = val ? Number(val) : null;
      document.querySelectorAll("[data-floor]").forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
      loadSeats();
    });
  });

  document.querySelectorAll("[data-zone]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.getAttribute("data-zone");
      filters.zone = val ? Number(val) : null;
      document.querySelectorAll("[data-zone]").forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
      loadSeats();
    });
  });

  const toggleChip = (id, key) => {
    const el = document.getElementById(id);
    el.addEventListener("click", () => {
      filters[key] = !filters[key];
      el.setAttribute("aria-pressed", String(filters[key]));
      loadSeats();
    });
  };
  toggleChip("filter-power", "power");
  toggleChip("filter-quiet", "quiet");
  toggleChip("filter-fav", "favoritesOnly");

  document.getElementById("seat-map-container").addEventListener("click", (e) => {
    if (e.target.id === "reset-filters-inline") {
      filters.floor = null;
      filters.zone = null;
      filters.power = false;
      filters.quiet = false;
      filters.favoritesOnly = false;
      document.querySelectorAll("[data-floor]").forEach((b) => b.setAttribute("aria-selected", String(!b.getAttribute("data-floor"))));
      document.querySelectorAll("[data-zone]").forEach((b) => b.setAttribute("aria-selected", String(!b.getAttribute("data-zone"))));
      ["filter-power", "filter-quiet", "filter-fav"].forEach((id) => document.getElementById(id).setAttribute("aria-pressed", "false"));
      loadSeats();
    }
  });
}

function wireBookingTabs() {
  document.querySelectorAll("[data-booking-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      bookingTab = btn.getAttribute("data-booking-tab");
      document.querySelectorAll("[data-booking-tab]").forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
      renderBookings();
    });
  });
}

function generateQrSvg(code) {
  // Deterministic 11x11 check-in visual matrix (zero external CDN dependency)
  const size = 11;
  const cells = [];
  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const corner = (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
      const border = (r === 0 || r === 2 || c === 0 || c === 2) && (r < 3 && c < 3);
      const dot = corner
        ? border || (r === 1 && c === 1) || (r === 1 && c === size - 2) || (r === size - 2 && c === 1) || r === 0 || r === 2 || c === 0 || c === 2 || c === size - 1 || c === size - 3 || r === size - 1 || r === size - 3
        : (((hash >>> ((r * size + c) % 31)) ^ (r * 7 + c * 13)) & 1) === 1;
      if (dot) {
        cells.push(`<rect x="${c * 6}" y="${r * 6}" width="5" height="5" fill="currentColor"/>`);
      }
    }
  }
  return `<svg width="66" height="66" viewBox="0 0 ${size * 6} ${size * 6}" role="img" aria-label="QR check-in code for ${code}" style="flex-shrink:0;border:1px solid var(--border-hairline);border-radius:6px;padding:4px;background:var(--bg-surface);color:var(--text-primary);">${cells.join("")}</svg>`;
}

async function refreshAll() {
  await Promise.all([
    loadStatus(),
    loadSeats(),
    loadBookings(),
    loadProfileAndCalendar(),
    loadRooms(),
    loadWaitlist(),
    loadStats(),
    refreshNotifications(),
  ]);
}

async function loadRooms() {
  const el = document.getElementById("rooms-list");
  if (!el) return;
  try {
    const rooms = await apiFetch("/api/rooms");
    el.innerHTML = rooms.map((rm) => `
      <div class="booking-row">
        <div class="booking-meta">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="mono" style="font-weight:600;">${rm.code}</span>
            <span style="font-weight:500;">${rm.name}</span>
            <span class="status-label ${rm.available ? "status-available" : rm.bookedByYou ? "status-mine" : "status-occupied"}">${rm.available ? "FREE" : rm.bookedByYou ? "MINE" : "BUSY"}</span>
          </div>
          <span class="caption">Floor ${rm.floor} · Capacity ${rm.capacity}${rm.hasProjector ? " · Projector" : ""}${rm.hasWhiteboard ? " · Whiteboard" : ""}</span>
        </div>
        <div class="booking-actions">
          ${rm.available ? `<input type="text" class="input" data-room-emails="${rm.id}" placeholder="Member emails (optional)" style="height:34px;width:210px;font-size:12px;" /><button type="button" class="btn btn-primary" data-book-room="${rm.id}">Reserve 2h</button>` : ""}
        </div>
      </div>`).join("");

    el.querySelectorAll("[data-book-room]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-book-room");
        const input = el.querySelector(`[data-room-emails="${id}"]`);
        try {
          await apiFetch(`/api/rooms/${id}/reserve`, {
            method: "POST",
            body: { memberEmails: input ? input.value.trim() : "", durationHours: 2 },
          });
          showToast("Study room reserved.");
          await refreshAll();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  } catch {}
}

async function loadWaitlist() {
  const el = document.getElementById("waitlist-body");
  if (!el) return;
  try {
    const items = await apiFetch("/api/waitlist/mine");
    if (!items.length) {
      el.innerHTML = `<p class="caption">No active waitlist holds.</p>`;
      return;
    }
    el.innerHTML = items.map((w) => `
      <div class="booking-row" style="padding:8px 0;">
        <span class="caption"><strong class="mono">${w.seatCode}</strong> · ${w.status}</span>
        <button type="button" class="btn btn-ghost" style="height:26px;padding:0 8px;font-size:11px;" data-leave-wl="${w.id}">Leave</button>
      </div>`).join("");
    el.querySelectorAll("[data-leave-wl]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await apiFetch(`/api/waitlist/${btn.getAttribute("data-leave-wl")}`, { method: "DELETE" });
        showToast("Removed from waitlist.");
        await loadWaitlist();
      });
    });
  } catch {}
}

async function loadStats() {
  try {
    const st = await apiFetch("/api/stats/me");
    document.getElementById("stat-hours").textContent = `${st.hoursStudied}h`;
    document.getElementById("stat-streak").textContent = `${st.streakDays}d`;
    document.getElementById("stat-zone").textContent = st.mostUsedZone;
    document.getElementById("stat-strikes").textContent = `${st.activeStrikes} / 3`;
  } catch {}
}

async function loadProfileAndCalendar() {
  try {
    const [me, holidays] = await Promise.all([
      apiFetch("/api/auth/me"),
      apiFetch("/api/public/holidays"),
    ]);
    const banner = document.getElementById("strike-banner");
    if (banner) {
      if (me.suspendedUntil && Date.parse(me.suspendedUntil) > Date.now()) {
        banner.className = "alert alert-error";
        banner.textContent = `Booking suspended until ${formatIstDateTime(me.suspendedUntil)} (${me.activeStrikes}/3 no-show strikes in 30 days). Contact library admin to reset.`;
        banner.classList.remove("hidden");
      } else if (me.activeStrikes > 0) {
        banner.className = "alert alert-warning";
        banner.textContent = `No-show strikes: ${me.activeStrikes} / 3 in the last 30 days. Reaching 3 triggers a 7-day suspension.`;
        banner.classList.remove("hidden");
      } else {
        banner.classList.add("hidden");
      }
    }
    const holEl = document.getElementById("holidays-list");
    if (holEl) {
      holEl.innerHTML = holidays.length
        ? holidays.map((h) => `<div class="booking-row" style="padding:8px 0;"><span class="caption">${h.description}</span><span class="caption mono">${h.date}</span></div>`).join("")
        : `<p class="caption">No upcoming holidays.</p>`;
    }
  } catch {
    // Non-blocking
  }
}

async function loadStatus() {
  try {
    const s = await apiFetch("/api/public/status");
    document.getElementById("kpi-available").textContent = `${s.availableSeats}`;
    document.getElementById("kpi-pending").textContent = `${s.pendingSeats}`;
    document.getElementById("kpi-occupied").textContent = `${s.occupiedSeats}`;
    document.getElementById("kpi-maint").textContent = `${s.maintenanceSeats}`;
    const pct = s.totalSeats ? Math.round(((s.occupiedSeats + s.pendingSeats) / s.totalSeats) * 100) : 0;
    document.getElementById("kpi-util").textContent = `${pct}% utilized`;
    document.getElementById("ist-clock").textContent = s.serverTimeIst;

    const ann = document.getElementById("announcements-body");
    ann.innerHTML = s.bannerMessage
      ? `<p class="body-text">${s.bannerMessage}</p><p class="caption" style="margin-top:6px;">Hours today: <span class="mono">${s.todayHours}</span></p>`
      : `<p class="caption">No active announcements. Hours today: <span class="mono">${s.todayHours}</span></p>`;
  } catch {
    // Non-blocking
  }
}

async function loadSeats() {
  try {
    const params = new URLSearchParams();
    if (filters.floor) params.set("floor", String(filters.floor));
    if (filters.zone) params.set("zone", String(filters.zone));
    if (filters.power) params.set("power", "true");
    if (filters.quiet) params.set("quiet", "true");
    if (filters.favoritesOnly) params.set("favoritesOnly", "true");

    const seats = await apiFetch(`/api/seats?${params.toString()}`);
    lastPollAt = Date.now();
    const free = seats.filter((s) => s.displayStatus === "AVAILABLE").length;
    document.getElementById("map-summary").textContent =
      `${filters.floor ? "Floor " + filters.floor : "All floors"} · ${filters.zone ? "Zone " + filters.zone : "All zones"} · ${free} of ${seats.length} free`;

    renderSeatMap(document.getElementById("seat-map-container"), seats, {
      onSeatSelect: (seat) => openDrawer(seat),
    });
    updateAgeCaption();
  } catch (err) {
    if (err.status === 401) {
      clearSession();
      window.location.href = "./";
    }
  }
}

async function loadBookings() {
  try {
    allBookings = await apiFetch("/api/reservations/mine");
    activeBooking = allBookings.find((b) => b.status === "PENDING_CHECKIN" || b.status === "ACTIVE") || null;
    renderActiveSession();
    renderBookings();
  } catch {
    // Keep existing UI on transient error
  }
}

function renderActiveSession() {
  const container = document.getElementById("active-session-body");
  if (!activeBooking) {
    document.getElementById("session-status-badge").textContent = "NONE";
    document.getElementById("session-status-badge").className = "status-label status-maintenance";
    container.innerHTML = `
      <div class="empty-state">
        <p class="body-text">No active seat reservation.</p>
        <p class="caption">Select any green FREE tile on the seat map to book for 1h, 2h, or 4h.</p>
      </div>`;
    return;
  }

  const isPending = activeBooking.status === "PENDING_CHECKIN";
  const badge = document.getElementById("session-status-badge");
  badge.textContent = isPending ? "HOLD" : "ACTIVE";
  badge.className = `status-label ${isPending ? "status-pending" : "status-mine"}`;

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:baseline;">
      <span class="mono" style="font-size:18px;font-weight:600;">${activeBooking.seatCode || activeBooking.roomCode}</span>
      <span class="kpi-value" id="session-countdown">--:--</span>
    </div>
    <p class="caption">
      ${isPending ? "Check in within grace period" : "Remaining study session"} ·
      <span class="mono">${formatIstTime(activeBooking.startTime)}–${formatIstTime(activeBooking.endTime)} IST</span>
    </p>
    ${isPending ? `
      <div class="alert alert-warning" style="margin-top:12px;align-items:center;justify-content:space-between;">
        <div>
          <div class="caption" style="color:inherit;">Scan QR or enter code</div>
          <strong class="mono" style="font-size:16px;letter-spacing:0.08em;">${activeBooking.checkinCode}</strong>
        </div>
        ${generateQrSvg(activeBooking.checkinCode)}
      </div>
      <form id="checkin-form" class="checkin-row" style="margin-top:12px;">
        <input id="checkin-input" class="input mono" maxlength="6" placeholder="Enter 6-char code" value="${activeBooking.checkinCode}" required />
        <button type="submit" class="btn btn-primary">Check in</button>
      </form>
    ` : ""}
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
      ${!isPending && !activeBooking.extended ? `<button type="button" class="btn" id="btn-extend">Extend +1h</button>` : ""}
      <button type="button" class="btn" id="btn-end-early">${isPending ? "Cancel booking" : "End early"}</button>
    </div>
  `;

  if (isPending) {
    document.getElementById("checkin-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = document.getElementById("checkin-input").value.trim();
      try {
        await apiFetch(`/api/reservations/${activeBooking.id}/check-in`, { method: "POST", body: { code } });
        showToast("Checked in. Study session is now active.");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  const extendBtn = document.getElementById("btn-extend");
  if (extendBtn) {
    extendBtn.addEventListener("click", async () => {
      try {
        await apiFetch(`/api/reservations/${activeBooking.id}/extend`, { method: "POST" });
        showToast("Session extended by 1 hour.");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  document.getElementById("btn-end-early").addEventListener("click", async () => {
    try {
      if (isPending) {
        await apiFetch(`/api/reservations/${activeBooking.id}`, { method: "DELETE" });
        showToast("Reservation cancelled.");
      } else {
        await apiFetch(`/api/reservations/${activeBooking.id}/end-early`, { method: "POST" });
        showToast("Session ended early. Seat is now free.");
      }
      await refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  renderCountdown();
}

function renderCountdown() {
  const el = document.getElementById("session-countdown");
  if (!el || !activeBooking) return;
  const target = activeBooking.status === "PENDING_CHECKIN"
    ? Date.parse(activeBooking.graceDeadline)
    : Date.parse(activeBooking.endTime);
  const diffSec = Math.max(0, Math.floor((target - Date.now()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  el.textContent = h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function renderBookings() {
  const listEl = document.getElementById("bookings-list");
  const now = Date.now();

  const filtered = allBookings.filter((b) => {
    if (bookingTab === "active") return b.status === "PENDING_CHECKIN" || b.status === "ACTIVE";
    if (bookingTab === "upcoming") return (b.status === "PENDING_CHECKIN") && Date.parse(b.startTime) > now;
    return ["COMPLETED", "CANCELLED", "NO_SHOW"].includes(b.status);
  });

  if (!filtered.length) {
    listEl.innerHTML = `<div class="empty-state"><p class="caption">No ${bookingTab} reservations.</p></div>`;
    return;
  }

  const badgeMap = {
    PENDING_CHECKIN: ["HOLD", "status-pending"],
    ACTIVE: ["ACTIVE", "status-mine"],
    COMPLETED: ["DONE", "status-available"],
    CANCELLED: ["CANCEL", "status-maintenance"],
    NO_SHOW: ["NO_SHOW", "status-occupied"],
  };

  listEl.innerHTML = filtered.map((b) => {
    const [label, cls] = badgeMap[b.status] || [b.status, "status-maintenance"];
    return `
      <div class="booking-row">
        <div class="booking-meta">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="mono" style="font-weight:600;">${b.seatCode || b.roomCode}</span>
            <span class="status-label ${cls}">${label}</span>
          </div>
          <span class="caption mono">${formatIstDateTime(b.startTime)} → ${formatIstTime(b.endTime)} IST</span>
        </div>
        <div class="booking-actions">
          ${b.status === "ACTIVE" && !b.extended ? `<button type="button" class="btn" data-action="extend" data-id="${b.id}">Extend +1h</button>` : ""}
          ${b.status === "ACTIVE" ? `<button type="button" class="btn" data-action="end" data-id="${b.id}">End early</button>` : ""}
          ${b.status === "PENDING_CHECKIN" ? `<button type="button" class="btn" data-action="cancel" data-id="${b.id}">Cancel</button>` : ""}
        </div>
      </div>`;
  }).join("");

  listEl.querySelectorAll("[data-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      const action = btn.getAttribute("data-action");
      try {
        if (action === "cancel") await apiFetch(`/api/reservations/${id}`, { method: "DELETE" });
        if (action === "extend") await apiFetch(`/api/reservations/${id}/extend`, { method: "POST" });
        if (action === "end") await apiFetch(`/api/reservations/${id}/end-early`, { method: "POST" });
        showToast("Booking updated.");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}

function updateAgeCaption() {
  const el = document.getElementById("poll-updated");
  if (!el || !lastPollAt) return;
  const secs = Math.max(0, Math.floor((Date.now() - lastPollAt) / 1000));
  el.textContent = `updated ${secs}s ago`;
}
