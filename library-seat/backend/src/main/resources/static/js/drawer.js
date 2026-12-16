/**
 * LibraryOS Booking Drawer (Slide-Over Desktop / Bottom Sheet Mobile)
 * Accessible focus trap, Esc to close, day timeline, duration 1h/2h/4h,
 * optimistic UI update with rollback on 409 Conflict.
 */

import { apiFetch, showToast } from "./api.js";
import { optimisticSetSeatStatus } from "./seatmap.js";

let activeSeat = null;
let selectedDuration = 2;
let lastFocusedEl = null;
let onBookedCallback = null;

export function initDrawer({ onBooked }) {
  onBookedCallback = onBooked;
  const backdrop = document.getElementById("drawer-backdrop");
  const closeBtn = document.getElementById("drawer-close");
  const confirmBtn = document.getElementById("drawer-confirm");
  const favBtn = document.getElementById("drawer-fav-btn");

  backdrop.addEventListener("click", closeDrawer);
  closeBtn.addEventListener("click", closeDrawer);

  document.addEventListener("keydown", (e) => {
    const drawer = document.getElementById("booking-drawer");
    if (!drawer.classList.contains("is-open")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeDrawer();
      return;
    }
    if (e.key === "Tab") trapFocus(e, drawer);
  });

  document.querySelectorAll("[data-duration]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedDuration = Number(btn.getAttribute("data-duration"));
      document.querySelectorAll("[data-duration]").forEach((b) => {
        b.setAttribute("aria-selected", String(b === btn));
      });
    });
  });

  favBtn.addEventListener("click", async () => {
    if (!activeSeat) return;
    try {
      const method = activeSeat.favorite ? "DELETE" : "POST";
      await apiFetch(`/api/favorites/${activeSeat.id}`, { method });
      activeSeat.favorite = !activeSeat.favorite;
      favBtn.textContent = activeSeat.favorite ? "Saved" : "Save seat";
      showToast(activeSeat.favorite ? `${activeSeat.code} saved to favourites` : `Removed from favourites`);
      if (onBookedCallback) onBookedCallback();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  const wlBtn = document.getElementById("drawer-waitlist-btn");
  if (wlBtn) {
    wlBtn.addEventListener("click", async () => {
      if (!activeSeat) return;
      try {
        await apiFetch("/api/waitlist", { method: "POST", body: { seatId: activeSeat.id } });
        showToast(`Joined waitlist for ${activeSeat.code} (10m hold on release).`);
        if (onBookedCallback) onBookedCallback();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  const issueBtn = document.getElementById("drawer-issue-btn");
  if (issueBtn) {
    issueBtn.addEventListener("click", async () => {
      if (!activeSeat) return;
      const desc = `Reported issue at ${activeSeat.code} (needs inspection)`;
      try {
        await apiFetch("/api/issues", { method: "POST", body: { seatId: activeSeat.id, category: "POWER", description: desc } });
        showToast(`Issue reported for ${activeSeat.code}. Marked MAINT.`);
        closeDrawer();
        if (onBookedCallback) onBookedCallback();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  confirmBtn.addEventListener("click", handleConfirmBooking);
}

export async function openDrawer(seat) {
  if (!seat) return;
  activeSeat = { ...seat };
  lastFocusedEl = document.activeElement;

  const drawer = document.getElementById("booking-drawer");
  const backdrop = document.getElementById("drawer-backdrop");
  const errorBox = document.getElementById("drawer-error");
  const confirmBtn = document.getElementById("drawer-confirm");
  const favBtn = document.getElementById("drawer-fav-btn");

  errorBox.classList.add("hidden");
  errorBox.textContent = "";

  document.getElementById("drawer-seat-code").textContent = seat.code;
  document.getElementById("drawer-seat-meta").textContent =
    `Floor ${seat.floor} · Zone ${seat.zone} · ${seat.hasPower ? "Power outlet" : "No power"} · ${seat.quiet ? "Quiet zone" : "Open study"}`;

  const badge = document.getElementById("drawer-status-badge");
  const map = {
    AVAILABLE: ["FREE", "status-available"],
    PENDING: ["HOLD", "status-pending"],
    OCCUPIED: ["BUSY", "status-occupied"],
    MINE: ["MINE", "status-mine"],
    MAINTENANCE: ["MAINT", "status-maintenance"],
  };
  const [label, cls] = map[seat.displayStatus] || ["BUSY", "status-occupied"];
  badge.textContent = label;
  badge.className = `status-label ${cls}`;

  favBtn.textContent = seat.favorite ? "Saved" : "Save seat";

  const canBook = seat.displayStatus === "AVAILABLE";
  confirmBtn.disabled = !canBook;
  confirmBtn.textContent = canBook
    ? "Confirm reservation"
    : seat.displayStatus === "MAINTENANCE"
      ? "Seat under maintenance"
      : seat.displayStatus === "MINE"
        ? "Already reserved by you"
        : "Seat currently unavailable";

  drawer.classList.add("is-open");
  backdrop.classList.add("is-open");
  drawer.setAttribute("aria-hidden", "false");
  document.getElementById("drawer-close").focus();

  await loadTimeline(seat.id);
}

export function closeDrawer() {
  const drawer = document.getElementById("booking-drawer");
  const backdrop = document.getElementById("drawer-backdrop");
  drawer.classList.remove("is-open");
  backdrop.classList.remove("is-open");
  drawer.setAttribute("aria-hidden", "true");
  if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
    lastFocusedEl.focus();
  }
}

async function loadTimeline(seatId) {
  const grid = document.getElementById("drawer-timeline");
  grid.innerHTML = `<span class="caption">Loading day schedule...</span>`;
  try {
    const blocks = await apiFetch(`/api/seats/${seatId}/timeline`);
    grid.innerHTML = blocks
      .map((b) => `<div class="timeline-block" data-state="${b.status}" title="${b.label} IST — ${b.status}">${b.label.slice(0, 5)}</div>`)
      .join("");
  } catch {
    grid.innerHTML = `<span class="caption">Could not load timeline.</span>`;
  }
}

async function handleConfirmBooking() {
  if (!activeSeat) return;
  const confirmBtn = document.getElementById("drawer-confirm");
  const errorBox = document.getElementById("drawer-error");
  errorBox.classList.add("hidden");

  // Optimistic UI update — immediately reflect reserved state
  const rollback = optimisticSetSeatStatus(activeSeat.id, "MINE");
  confirmBtn.disabled = true;
  confirmBtn.textContent = "Reserving...";

  try {
    const res = await apiFetch("/api/reservations", {
      method: "POST",
      body: {
        seatId: activeSeat.id,
        startTime: new Date().toISOString(),
        durationHours: selectedDuration,
      },
    });
    showToast(`Reserved ${res.seatCode} · Check-in code: ${res.checkinCode}`);
    closeDrawer();
    if (onBookedCallback) await onBookedCallback();
  } catch (err) {
    // Rollback optimistic tile update on 409 Conflict or validation failure
    rollback();
    errorBox.textContent = err.message || "Could not complete reservation.";
    errorBox.classList.remove("hidden");
    confirmBtn.disabled = false;
    confirmBtn.textContent = "Confirm reservation";
    showToast(err.message || "Reservation conflict", "error");
  }
}

function trapFocus(e, container) {
  const focusables = container.querySelectorAll(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
