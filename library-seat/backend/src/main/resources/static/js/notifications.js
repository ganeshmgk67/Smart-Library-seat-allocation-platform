/**
 * LibraryOS Notification Centre (ES Module)
 * Bell toggle, unread badge count, 10s polling (paused when tab hidden).
 */

import { apiFetch, formatIstDateTime } from "./api.js";

export function initNotifications() {
  const bellBtn = document.getElementById("notif-bell");
  const popover = document.getElementById("notif-popover");
  const markAllBtn = document.getElementById("notif-mark-all");
  if (!bellBtn || !popover) return;

  bellBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const opening = popover.classList.contains("hidden");
    popover.classList.toggle("hidden", !opening);
    bellBtn.setAttribute("aria-expanded", String(opening));
    if (opening) refreshNotifications();
  });

  document.addEventListener("click", (e) => {
    if (!popover.contains(e.target) && e.target !== bellBtn) {
      popover.classList.add("hidden");
      bellBtn.setAttribute("aria-expanded", "false");
    }
  });

  if (markAllBtn) {
    markAllBtn.addEventListener("click", async () => {
      await apiFetch("/api/notifications/read-all", { method: "POST" });
      await refreshNotifications();
    });
  }

  refreshNotifications();
  setInterval(() => {
    if (!document.hidden) refreshNotifications();
  }, 10000);
}

export async function refreshNotifications() {
  const badge = document.getElementById("notif-badge");
  const listEl = document.getElementById("notif-list");
  if (!badge || !listEl) return;

  try {
    const data = await apiFetch("/api/notifications");
    if (data.unreadCount > 0) {
      badge.textContent = String(data.unreadCount);
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }

    if (!data.items.length) {
      listEl.innerHTML = `<p class="caption" style="padding:12px;">No notifications yet.</p>`;
      return;
    }

    listEl.innerHTML = data.items.map((n) => `
      <div class="booking-row" style="padding:8px 0;opacity:${n.read ? 0.65 : 1};">
        <div class="booking-meta">
          <span style="font-size:12px;font-weight:${n.read ? 400 : 600};">${n.title}</span>
          <span class="caption">${n.message}</span>
          <span class="caption mono" style="font-size:10px;">${formatIstDateTime(n.createdAt)}</span>
        </div>
      </div>`).join("");
  } catch {
    // Non-blocking
  }
}
