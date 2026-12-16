/**
 * LibraryOS Seat Map Module (ES Module)
 * Visual Chair-Icon Seat Cards inspired by modern reading-room booking layouts.
 * Diff-only DOM patching keeps focus and scroll intact across live polls.
 */

const STATUS_META = {
  AVAILABLE:   { label: "Available", title: "Available to reserve" },
  PENDING:     { label: "Hold",      title: "Reserved, awaiting check-in" },
  OCCUPIED:    { label: "Occupied",  title: "Currently occupied" },
  MINE:        { label: "Your seat", title: "Your reservation" },
  MAINTENANCE: { label: "Maint",     title: "Under maintenance" },
};

/* Crisp illustrated ergonomic chair icon (inherits currentColor) */
const ICON_CHAIR = `
<svg class="chair-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
  <!-- backrest -->
  <rect x="17" y="8" width="30" height="24" rx="7" fill="currentColor" fill-opacity="0.92"/>
  <rect x="21" y="12" width="22" height="5" rx="2.5" fill="#FFFFFF" fill-opacity="0.22"/>
  <!-- armrests -->
  <rect x="9" y="27" width="6" height="14" rx="3" fill="currentColor" fill-opacity="0.72"/>
  <rect x="49" y="27" width="6" height="14" rx="3" fill="currentColor" fill-opacity="0.72"/>
  <!-- seat cushion -->
  <rect x="14" y="34" width="36" height="10" rx="5" fill="currentColor"/>
  <!-- pedestal stem -->
  <rect x="29.5" y="44" width="5" height="9" rx="2" fill="currentColor" fill-opacity="0.72"/>
  <!-- wheeled base -->
  <path d="M19 55C23 52 41 52 45 55" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-opacity="0.8"/>
  <circle cx="19" cy="56" r="2.2" fill="currentColor" fill-opacity="0.8"/>
  <circle cx="32" cy="57" r="2.2" fill="currentColor" fill-opacity="0.8"/>
  <circle cx="45" cy="56" r="2.2" fill="currentColor" fill-opacity="0.8"/>
</svg>`;

const ICON_POWER = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg>`;
const ICON_QUIET = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`;
const ICON_STAR  = `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;

const ICON_CHECK = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
const ICON_CLOCK = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg>`;
const ICON_CROSS = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

function statusBadgeIcon(status) {
  if (status === "AVAILABLE" || status === "MINE") return ICON_CHECK;
  if (status === "PENDING") return ICON_CLOCK;
  if (status === "OCCUPIED") return ICON_CROSS;
  return "";
}

let lastStructureKey = "";
let currentSeatMap = new Map();

export function getSeatById(id) {
  return currentSeatMap.get(Number(id)) || null;
}

/**
 * Optimistically update a single seat tile before server confirms.
 * Returns a rollback function if the API responds with 409 Conflict.
 */
export function optimisticSetSeatStatus(seatId, tempStatus) {
  const seat = currentSeatMap.get(Number(seatId));
  if (!seat) return () => {};
  const previous = seat.displayStatus;
  seat.displayStatus = tempStatus;
  const tile = document.querySelector(`[data-seat-id="${seatId}"]`);
  if (tile) patchTile(tile, seat);
  return () => {
    seat.displayStatus = previous;
    const t = document.querySelector(`[data-seat-id="${seatId}"]`);
    if (t) patchTile(t, seat);
  };
}

export function renderSeatMap(container, seats, { onSeatSelect }) {
  currentSeatMap = new Map(seats.map((s) => [s.id, s]));

  if (!seats.length) {
    lastStructureKey = "empty";
    container.innerHTML = `
      <div class="empty-state">
        <p class="body-text">No seats match the current filters.</p>
        <button type="button" class="btn" id="reset-filters-inline">Reset filters</button>
      </div>`;
    return;
  }

  // Group seats by "Floor X · Zone Y"
  const groups = new Map();
  for (const s of seats) {
    const key = `F${s.floor}-Z${s.zone}`;
    if (!groups.has(key)) groups.set(key, { floor: s.floor, zone: s.zone, items: [] });
    groups.get(key).items.push(s);
  }

  const structureKey = [...groups.keys()].join(",") + "|" + seats.map((s) => s.id).join(",");

  if (structureKey !== lastStructureKey) {
    lastStructureKey = structureKey;
    container.innerHTML = "";
    for (const [key, g] of groups) {
      const section = document.createElement("section");
      section.className = "zone-section";
      section.setAttribute("data-zone-key", key);
      const freeCount = g.items.filter((i) => i.displayStatus === "AVAILABLE").length;

      section.innerHTML = `
        <div class="zone-header">
          <span class="zone-title">Floor ${g.floor} · Zone ${g.zone}</span>
          <span class="caption mono zone-count" data-zone-count="${key}">${freeCount} of ${g.items.length} free</span>
        </div>
        <div class="seat-grid" role="list"></div>
      `;

      const grid = section.querySelector(".seat-grid");
      for (const seat of g.items) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "seat-tile chair-card";
        btn.setAttribute("role", "listitem");
        btn.setAttribute("data-seat-id", String(seat.id));
        btn.addEventListener("click", () => onSeatSelect(getSeatById(seat.id)));
        patchTile(btn, seat);
        grid.appendChild(btn);
      }
      container.appendChild(section);
    }
    return;
  }

  // Diff-only patch for live polling updates
  for (const [key, g] of groups) {
    const countEl = container.querySelector(`[data-zone-count="${key}"]`);
    const freeCount = g.items.filter((i) => i.displayStatus === "AVAILABLE").length;
    const label = `${freeCount} of ${g.items.length} free`;
    if (countEl && countEl.textContent !== label) countEl.textContent = label;

    for (const seat of g.items) {
      const tile = container.querySelector(`[data-seat-id="${seat.id}"]`);
      if (tile) patchTile(tile, seat);
    }
  }
}

function patchTile(tile, seat) {
  const meta = STATUS_META[seat.displayStatus] || STATUS_META.OCCUPIED;
  const sig = `${seat.displayStatus}|${seat.favorite}|${seat.hasPower}|${seat.quiet}`;
  if (tile.getAttribute("data-sig") === sig) return;

  tile.setAttribute("data-sig", sig);
  tile.setAttribute("data-status", seat.displayStatus);
  const amenities = [
    seat.hasPower ? "Power outlet" : null,
    seat.quiet ? "Quiet zone" : null,
    seat.favorite ? "Favourite" : null,
  ].filter(Boolean).join(" · ");

  tile.title = `${seat.code} — ${meta.title}${amenities ? " (" + amenities + ")" : ""}`;
  tile.setAttribute(
    "aria-label",
    `Seat ${seat.code}, Floor ${seat.floor} Zone ${seat.zone}, ${meta.title}${amenities ? ", " + amenities : ""}`
  );

  const badgeSvg = statusBadgeIcon(seat.displayStatus);

  tile.innerHTML = `
    <span class="chair-status-top">${meta.label}</span>
    <span class="chair-icon-wrap">${ICON_CHAIR}</span>
    <span class="seat-id">${seat.code}</span>
    <span class="chair-badges">
      <span class="chair-dot" aria-hidden="true">${badgeSvg}</span>
      ${seat.hasPower ? `<span class="chair-amenity" title="Power outlet">${ICON_POWER}</span>` : ""}
      ${seat.quiet ? `<span class="chair-amenity" title="Quiet zone">${ICON_QUIET}</span>` : ""}
      ${seat.favorite ? `<span class="chair-amenity chair-star" title="Favourite">${ICON_STAR}</span>` : ""}
    </span>
  `;
}
