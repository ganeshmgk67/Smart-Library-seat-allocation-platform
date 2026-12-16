/**
 * LibraryOS Admin Console Controller (admin.html)
 * Plain inline SVG charts in token colours (zero chart library dependencies).
 * Manages analytics, exam-season mode, seat issues, strikes, holidays,
 * announcements, audit log, and authenticated CSV / backup downloads.
 */

import {
  apiFetch,
  clearSession,
  formatIstDateTime,
  getCurrentUser,
  getToken,
  initTheme,
  showToast,
} from "./api.js";

document.addEventListener("DOMContentLoaded", async () => {
  const user = getCurrentUser();
  if (!getToken() || !user) {
    window.location.href = "./";
    return;
  }
  if (user.role !== "ADMIN") {
    showToast("Administrator access required.", "error");
    window.location.href = "./dashboard.html";
    return;
  }

  initTheme(document.getElementById("theme-toggle"));
  document.getElementById("admin-label").textContent = user.fullName;

  document.getElementById("logout-btn").addEventListener("click", async () => {
    try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch {}
    clearSession();
    window.location.href = "./";
  });

  wireControls();
  await refreshAdmin();
});

function wireControls() {
  document.getElementById("exam-toggle-btn").addEventListener("click", async (e) => {
    const currentlyOn = e.currentTarget.getAttribute("data-enabled") === "true";
    try {
      await apiFetch("/api/admin/exam-mode", { method: "POST", body: { enabled: !currentlyOn } });
      showToast(`Exam-season mode ${!currentlyOn ? "enabled" : "disabled"}.`);
      await refreshAdmin();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("announcement-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("ann-title").value.trim();
    const body = document.getElementById("ann-body").value.trim();
    try {
      await apiFetch("/api/admin/announcements", { method: "POST", body: { title, body } });
      e.target.reset();
      showToast("Announcement published.");
      await refreshAdmin();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("holiday-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const date = document.getElementById("hol-date").value;
    const description = document.getElementById("hol-desc").value.trim();
    try {
      await apiFetch("/api/admin/holidays", { method: "POST", body: { date, description } });
      e.target.reset();
      showToast("Holiday added.");
      await refreshAdmin();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("export-res-btn").addEventListener("click", () => downloadAuthorized("/api/admin/export/reservations.csv", "libraryos-reservations.csv"));
  document.getElementById("export-audit-btn").addEventListener("click", () => downloadAuthorized("/api/admin/export/audit.csv", "libraryos-audit.csv"));
  document.getElementById("export-backup-btn").addEventListener("click", () => downloadAuthorized("/api/admin/backup", "libraryos-backup.json"));
}

async function downloadAuthorized(url, filename) {
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    showToast(`Downloaded ${filename}`);
    await loadAuditLogs();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function refreshAdmin() {
  try {
    await Promise.all([loadAnalytics(), loadIssues(), loadStrikes(), loadHolidays(), loadAuditLogs()]);
  } catch (err) {
    if (err?.status === 401) {
      clearSession();
      showToast("Session expired. Please sign in again.", "error");
      window.location.href = "./";
      return;
    }
    if (err?.status === 403) {
      showToast("Administrator access required.", "error");
      window.location.href = "./dashboard.html";
      return;
    }
    showToast(err?.message || "Failed to load admin console.", "error");
  }
}

async function loadAnalytics() {
  const a = await apiFetch("/api/admin/analytics");
  document.getElementById("adm-occupancy").textContent = `${a.occupancyPct}%`;
  document.getElementById("adm-active").textContent = `${a.activeSessions}`;
  document.getElementById("adm-noshow").textContent = `${a.noShowRate}%`;
  document.getElementById("adm-issues").textContent = `${a.openIssues}`;
  document.getElementById("adm-peak-label").textContent = `Peak: ${a.peakHour} IST`;

  const toggle = document.getElementById("exam-toggle-btn");
  toggle.setAttribute("data-enabled", String(a.examSeasonMode));
  toggle.textContent = a.examSeasonMode ? "Disable exam-season mode" : "Enable exam-season mode";
  document.getElementById("exam-badge").textContent = a.examSeasonMode ? "ACTIVE" : "NORMAL";
  document.getElementById("exam-badge").className = `status-label ${a.examSeasonMode ? "status-pending" : "status-available"}`;

  // Plain inline SVG vertical bar chart: Occupancy by Hour
  const barW = 28, gap = 8, chartH = 140;
  const totalW = a.hourly.length * (barW + gap);
  const bars = a.hourly.map((h, i) => {
    const bh = Math.max(4, Math.round((h.pct / 100) * (chartH - 24)));
    const x = i * (barW + gap);
    const y = chartH - 20 - bh;
    const isPeak = h.hour === a.peakHour;
    const fill = isPeak ? "var(--status-pending)" : "var(--text-primary)";
    return `<g>
      <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="4" fill="${fill}" opacity="${isPeak ? 1 : 0.78}"/>
      <text x="${x + barW / 2}" y="${chartH - 4}" text-anchor="middle" font-size="9" fill="var(--text-muted)" font-family="var(--font-mono)">${h.hour.slice(0, 2)}</text>
    </g>`;
  }).join("");
  document.getElementById("chart-hourly").innerHTML =
    `<svg viewBox="0 0 ${totalW} ${chartH}" style="width:100%;height:150px;" role="img" aria-label="Hourly occupancy chart">${bars}</svg>`;

  // Plain inline SVG horizontal bars: Zone Utilization
  document.getElementById("chart-zones").innerHTML = a.zoneUtilization.map((z) => `
    <div style="display:grid;grid-template-columns:64px 1fr 44px;align-items:center;gap:10px;padding:5px 0;">
      <span class="caption mono">${z.zone}</span>
      <svg viewBox="0 0 100 10" style="width:100%;height:10px;" aria-hidden="true">
        <rect width="100" height="10" rx="3" fill="var(--bg-surface-2)"/>
        <rect width="${z.pct}" height="10" rx="3" fill="${z.pct > 75 ? "var(--status-occupied)" : "var(--status-available)"}"/>
      </svg>
      <span class="caption mono" style="text-align:right;">${z.pct}%</span>
    </div>`).join("");
}

async function loadIssues() {
  const list = await apiFetch("/api/admin/issues");
  const el = document.getElementById("issues-list");
  if (!list.length) {
    el.innerHTML = `<p class="caption">No reported seat issues.</p>`;
    return;
  }
  el.innerHTML = list.map((i) => `
    <div class="booking-row">
      <div class="booking-meta">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="mono" style="font-weight:600;">${i.seatCode}</span>
          <span class="status-label ${i.status === "OPEN" ? "status-pending" : "status-available"}">${i.status}</span>
          <span class="caption mono">${i.category}</span>
        </div>
        <span class="caption">${i.description} · reported by ${i.reporterEmail}</span>
      </div>
      <div class="booking-actions">
        ${i.status === "OPEN" ? `<button type="button" class="btn btn-primary" data-resolve-id="${i.id}">Resolve & restore</button>` : ""}
      </div>
    </div>`).join("");

  el.querySelectorAll("[data-resolve-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await apiFetch(`/api/admin/issues/${btn.getAttribute("data-resolve-id")}/resolve`, { method: "PATCH" });
        showToast("Issue resolved. Seat restored to active map.");
        await refreshAdmin();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}

async function loadStrikes() {
  const students = await apiFetch("/api/admin/users/strikes");
  const el = document.getElementById("strikes-list");
  el.innerHTML = students.map((s) => `
    <div class="booking-row">
      <div class="booking-meta">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-weight:500;">${s.fullName}</span>
          <span class="status-label ${s.suspendedUntil ? "status-occupied" : s.activeStrikes > 0 ? "status-pending" : "status-available"}">${s.activeStrikes} / 3</span>
        </div>
        <span class="caption mono">${s.email}${s.suspendedUntil ? " · suspended until " + formatIstDateTime(s.suspendedUntil) : ""}</span>
      </div>
      <div class="booking-actions">
        ${s.activeStrikes > 0 || s.suspendedUntil ? `<button type="button" class="btn" data-reset-user="${s.id}">Reset strikes</button>` : `<span class="caption">Clear</span>`}
      </div>
    </div>`).join("");

  el.querySelectorAll("[data-reset-user]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await apiFetch(`/api/admin/users/${btn.getAttribute("data-reset-user")}/strikes/reset`, { method: "POST" });
        showToast("Student strikes reset.");
        await refreshAdmin();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}

async function loadHolidays() {
  const list = await apiFetch("/api/public/holidays");
  const el = document.getElementById("admin-holidays-list");
  el.innerHTML = list.map((h) => `
    <div class="booking-row" style="padding:8px 0;">
      <span class="caption"><strong class="mono">${h.date}</strong> · ${h.description}</span>
      <button type="button" class="btn btn-ghost" style="height:28px;padding:0 8px;" data-del-hol="${h.id}">Remove</button>
    </div>`).join("");

  el.querySelectorAll("[data-del-hol]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await apiFetch(`/api/admin/holidays/${btn.getAttribute("data-del-hol")}`, { method: "DELETE" });
      showToast("Holiday removed.");
      await refreshAdmin();
    });
  });
}

async function loadAuditLogs() {
  const logs = await apiFetch("/api/admin/audit-logs");
  document.getElementById("audit-list").innerHTML = logs.map((l) => `
    <div class="booking-row" style="padding:8px 0;">
      <div class="booking-meta">
        <span style="font-size:13px;"><strong class="mono">${l.action}</strong> · ${l.details}</span>
        <span class="caption mono">${l.actorEmail} · ${l.targetType}:${l.targetId} · ${formatIstDateTime(l.createdAt)}</span>
      </div>
    </div>`).join("");
}
