/**
 * LibraryOS Auth Screen Controller (index.html)
 * Structured two-column Swiss composition:
 * - Left: live library status fetched from GET /api/public/status (Asia/Kolkata)
 * - Right: Login / Register segmented form with inline errors & lockout handling
 */

import { apiFetch, initTheme, saveSession, getToken, getCurrentUser, showToast } from "./api.js";

let activeMode = "login";
let lastFetchedAt = null;
let pollTimer = null;

document.addEventListener("DOMContentLoaded", () => {
  const themeBtn = document.getElementById("theme-toggle");
  initTheme(themeBtn);

  // If already authenticated, route to the appropriate workspace
  if (getToken() && getCurrentUser()) {
    const user = getCurrentUser();
    window.location.href = user.role === "ADMIN" ? "./admin.html" : "./dashboard.html";
    return;
  }

  wireTabs();
  wireForm();
  wireDemoButtons();
  loadLiveStatus();

  // Refresh live public status every 10s; pause when tab is hidden
  pollTimer = setInterval(() => {
    if (!document.hidden) loadLiveStatus();
  }, 10000);

  // Update "updated Ns ago" caption every second
  setInterval(updateAgeCaption, 1000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) loadLiveStatus();
  });
});

function wireTabs() {
  const tabLogin = document.getElementById("tab-login");
  const tabRegister = document.getElementById("tab-register");
  const nameField = document.getElementById("field-fullname");
  const nameInput = document.getElementById("input-fullname");
  const passwordHint = document.getElementById("password-hint");
  const submitBtn = document.getElementById("auth-submit");
  const errorBox = document.getElementById("auth-error");

  function setMode(mode) {
    activeMode = mode;
    const isRegister = mode === "register";
    const tabsEl = document.getElementById("auth-tabs");
    if (tabsEl) tabsEl.setAttribute("data-mode", mode);
    const titleEl = document.querySelector(".form-title");
    if (titleEl) titleEl.textContent = isRegister ? "Create an account" : "Welcome back";

    tabLogin.setAttribute("aria-selected", String(!isRegister));
    tabRegister.setAttribute("aria-selected", String(isRegister));
    nameField.classList.toggle("hidden", !isRegister);
    nameInput.required = isRegister;
    passwordHint.classList.toggle("hidden", !isRegister);
    submitBtn.textContent = isRegister ? "Create student account" : "Sign in";
    errorBox.classList.add("hidden");
    errorBox.textContent = "";
    document.getElementById("input-password").setAttribute(
      "autocomplete",
      isRegister ? "new-password" : "current-password"
    );
  }

  tabLogin.addEventListener("click", () => setMode("login"));
  tabRegister.addEventListener("click", () => setMode("register"));
}

function wireForm() {
  const form = document.getElementById("auth-form");
  const errorBox = document.getElementById("auth-error");
  const submitBtn = document.getElementById("auth-submit");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.classList.add("hidden");
    errorBox.textContent = "";

    const email = document.getElementById("input-email").value.trim();
    const password = document.getElementById("input-password").value;
    const fullName = document.getElementById("input-fullname").value.trim();

    if (activeMode === "register" && password.length < 8) {
      showError("Password must be at least 8 characters.");
      return;
    }

    const originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = activeMode === "register" ? "Creating account..." : "Signing in...";

    try {
      const endpoint = activeMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload = activeMode === "register" ? { fullName, email, password } : { email, password };
      const data = await apiFetch(endpoint, { method: "POST", body: payload });

      saveSession(data);
      showToast(`Signed in as ${data.user.fullName}`);
      window.location.href = data.user.role === "ADMIN" ? "./admin.html" : "./dashboard.html";
    } catch (err) {
      showError(err.message || "Unable to sign in. Please try again.");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove("hidden");
  }
}

function wireDemoButtons() {
  document.querySelectorAll("[data-demo-email]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("tab-login").click();
      document.getElementById("input-email").value = btn.getAttribute("data-demo-email");
      document.getElementById("input-password").value = btn.getAttribute("data-demo-pass");
      document.getElementById("input-email").focus();
    });
  });
}

async function loadLiveStatus() {
  const stateEl = document.getElementById("status-open-badge");
  if (!stateEl) return;

  try {
    const s = await apiFetch("/api/public/status");
    lastFetchedAt = Date.now();

    stateEl.textContent = s.open ? "OPEN" : "CLOSED";
    stateEl.className = `status-label ${s.open ? "status-available" : "status-occupied"}`;

    document.getElementById("status-time").textContent = s.serverTimeIst || "--:-- IST";
    document.getElementById("status-hours").textContent = s.todayHours || "--";
    document.getElementById("kpi-available").textContent = `${s.availableSeats}`;
    document.getElementById("kpi-pending").textContent = `${s.pendingSeats}`;
    document.getElementById("kpi-occupied").textContent = `${s.occupiedSeats}`;
    document.getElementById("kpi-total").textContent = `${s.totalSeats}`;
    document.getElementById("status-error").classList.add("hidden");

    const banner = document.getElementById("public-banner");
    if (s.examSeasonMode || s.bannerMessage) {
      banner.textContent = s.examSeasonMode
        ? `Exam-season mode active · Max 2h/day · 10 min check-in grace${s.bannerMessage ? " · " + s.bannerMessage : ""}`
        : s.bannerMessage;
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }

    updateAgeCaption();
  } catch {
    const errEl = document.getElementById("status-error");
    if (errEl) errEl.classList.remove("hidden");
  }
}

function updateAgeCaption() {
  const el = document.getElementById("status-updated");
  if (!el || !lastFetchedAt) return;
  const secs = Math.max(0, Math.floor((Date.now() - lastFetchedAt) / 1000));
  el.textContent = `updated ${secs}s ago`;
}
