/* MagicMirror Module: MMM-MonicaCRM
 * Vertical agenda view of upcoming Monica CRM birthdays and reminders.
 *
 * By: Donasiano Christie
 * MIT Licensed
 */

Module.register("MMM-MonicaCRM", {

  // ─── Default Configuration ────────────────────────────────────────────────
  defaults: {
    apiUrl: "",                        // e.g. "https://app.monicahq.com"
    apiToken: "",                      // Monica Personal Access Token
    updateInterval: 10 * 60 * 1000,    // Refresh every 10 minutes
    animationSpeed: 1000,

    // What to show
    showUpcomingBirthdays: true,
    showUpcomingReminders: true,

    // Agenda layout
    daysToShow: 7,                     // Rolling window starting today
    hideEmptyDays: false,              // true = only list days that have events
    maxEventsPerDay: 4,                // Extra events collapse into "+N more"
    fadeFuture: true,                  // Later days gradually dim
    showBirthdayAge: true,             // "turns 34" when the birth year is known
  },

  // ─── Lifecycle: Module Start ──────────────────────────────────────────────
  start() {
    Log.info("[MMM-MonicaCRM] Starting module");
    this.loaded = false;
    this.error = null;

    this.birthdays = [];
    this.reminders = [];

    this.config.daysToShow = Math.max(1, Math.min(14, Number(this.config.daysToShow) || 7));

    this.scheduleUpdate();
    this.scheduleMidnightRefresh();
    this.updateData();
  },

  // ─── Lifecycle: Header / Styles / Scripts / Translations ──────────────────
  getHeader() {
    return this.data.header;
  },

  getStyles() {
    return ["MMM-MonicaCRM.css"];
  },

  getScripts() {
    return [];
  },

  getTranslations() {
    return {
      en: "translations/en.json",
    };
  },

  // ─── DOM Builder ─────────────────────────────────────────────────────────
  getDom() {
    const wrapper = document.createElement("div");
    wrapper.className = "mmm-monica-crm";

    if (this.error) {
      wrapper.innerHTML = `<span class="small dimmed monica-error"></span>`;
      wrapper.firstChild.textContent = `⚠ ${this.error}`;
      return wrapper;
    }

    if (!this.loaded) {
      wrapper.innerHTML = `<span class="small dimmed">${this.translate("LOADING")}</span>`;
      return wrapper;
    }

    wrapper.appendChild(this.buildAgenda());
    return wrapper;
  },

  // ─── Helper: Build the vertical agenda ────────────────────────────────────
  buildAgenda() {
    const agenda = document.createElement("div");
    agenda.className = "monica-agenda";

    const lang = (window.config && window.config.language) || "en";
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Collect every day first so we can tell whether the whole window is empty.
    const days = [];
    for (let i = 0; i < this.config.daysToShow; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      days.push({ date, offset: i, events: this.getEventsForDate(this.toLocalDateStr(date)) });
    }

    const windowIsEmpty = days.every((d) => d.events.length === 0);
    let rowsRendered = 0;

    // With hideEmptyDays, "today" stays as the visual anchor unless nothing is coming up at all.
    if (!(this.config.hideEmptyDays && windowIsEmpty)) {
      days.forEach((d) => {
        if (d.events.length === 0 && this.config.hideEmptyDays && d.offset !== 0) return;
        agenda.appendChild(this.buildDayRow(d.date, d.offset, d.events, lang));
        rowsRendered += 1;
      });
    }

    if (rowsRendered === 0) {
      const empty = document.createElement("div");
      empty.className = "small dimmed monica-all-clear";
      empty.textContent = this.translate("NOTHING_UPCOMING");
      agenda.appendChild(empty);
    }

    return agenda;
  },

  // ─── Helper: One row = date gutter + event list ───────────────────────────
  buildDayRow(date, offset, events, lang) {
    const row = document.createElement("div");
    row.className = "monica-day-row";
    if (offset === 0) row.classList.add("monica-today");
    if (events.length === 0) row.classList.add("monica-empty");
    if (this.config.fadeFuture) {
      // Day 0 = full strength, last day = ~55%
      const span = Math.max(1, this.config.daysToShow - 1);
      row.style.opacity = String(Math.round((1 - (offset / span) * 0.45) * 100) / 100);
    }

    // ── Date gutter ──
    const gutter = document.createElement("div");
    gutter.className = "monica-gutter";

    const primary = document.createElement("div");
    primary.className = "monica-gutter-primary";
    if (offset === 0) primary.textContent = this.translate("TODAY");
    else if (offset === 1) primary.textContent = this.translate("TOMORROW");
    else primary.textContent = date.toLocaleDateString(lang, { weekday: "short" });

    const secondary = document.createElement("div");
    secondary.className = "monica-gutter-secondary";
    secondary.textContent = date.toLocaleDateString(lang, { month: "short", day: "numeric" });

    gutter.appendChild(primary);
    gutter.appendChild(secondary);
    row.appendChild(gutter);

    // ── Event list ──
    const list = document.createElement("div");
    list.className = "monica-events";

    if (events.length === 0) {
      const none = document.createElement("div");
      none.className = "monica-nothing";
      none.textContent = "—";
      list.appendChild(none);
    } else {
      const max = this.config.maxEventsPerDay;
      // If exactly one would be hidden, just show it instead of "+1 more".
      const visible = events.length === max + 1 ? events : events.slice(0, max);

      visible.forEach((ev) => list.appendChild(this.buildEvent(ev)));

      const hidden = events.length - visible.length;
      if (hidden > 0) {
        const more = document.createElement("div");
        more.className = "monica-more";
        more.textContent = this.translate("MORE").replace("{count}", hidden);
        list.appendChild(more);
      }
    }

    row.appendChild(list);
    return row;
  },

  // ─── Helper: One event line (icon + text, never colour alone) ─────────────
  buildEvent(ev) {
    const line = document.createElement("div");
    line.className = `monica-event monica-event-${ev.type}`;

    const icon = document.createElement("i");
    icon.className = `fa ${ev.type === "birthday" ? "fa-birthday-cake" : "fa-bell"} monica-icon`;
    icon.setAttribute("aria-hidden", "true");

    const text = document.createElement("span");
    text.className = "monica-event-text";
    text.textContent = ev.label;

    line.appendChild(icon);
    line.appendChild(text);

    if (ev.detail) {
      const detail = document.createElement("span");
      detail.className = "monica-event-detail";
      detail.textContent = ev.detail;
      line.appendChild(detail);
    }

    return line;
  },

  // ─── Helper: Events for a local "YYYY-MM-DD" ──────────────────────────────
  getEventsForDate(dayStr) {
    const events = [];

    if (this.config.showUpcomingBirthdays) {
      this.birthdays
        .filter((b) => b.occursOn === dayStr)
        .forEach((b) => {
          const showAge = this.config.showBirthdayAge && b.turning != null && b.turning > 0;
          events.push({
            type: "birthday",
            label: b.name,
            detail: showAge ? this.translate("TURNS").replace("{age}", b.turning) : "",
          });
        });
    }

    if (this.config.showUpcomingReminders) {
      this.reminders
        .filter((r) => r.occursOn === dayStr)
        .forEach((r) => events.push({ type: "reminder", label: r.title, detail: "" }));
    }

    return events;
  },

  // ─── Helper: local date -> "YYYY-MM-DD" (no UTC conversion) ───────────────
  toLocalDateStr(d) {
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${mm}-${dd}`;
  },

  // ─── Data Scheduling ─────────────────────────────────────────────────────
  scheduleUpdate() {
    setInterval(() => this.updateData(), this.config.updateInterval);
  },

  // Re-fetch just after local midnight so "Today" never goes stale overnight.
  scheduleMidnightRefresh() {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    setTimeout(() => {
      this.updateData();
      this.scheduleMidnightRefresh();
    }, nextMidnight - now);
  },

  updateData() {
    if (!this.config.apiToken || !this.config.apiUrl) {
      this.error = "Missing apiUrl or apiToken in config.";
      this.updateDom(this.config.animationSpeed);
      return;
    }

    this.sendSocketNotification("MONICA_FETCH", {
      apiUrl: this.config.apiUrl,
      apiToken: this.config.apiToken,
      daysToShow: this.config.daysToShow,
    });
  },

  // ─── Socket Notifications (from node_helper) ─────────────────────────────
  socketNotificationReceived(notification, payload) {
    console.log("notification: " + notification);
    console.log("payload: " + JSON.stringify(payload));
    switch (notification) {
      case "MONICA_DATA":
        this.loaded = true;
        this.error = null;
        this.birthdays = payload.birthdays || [];
        this.reminders = payload.reminders || [];
        this.updateDom(this.config.animationSpeed);
        break;

      case "MONICA_ERROR":
        this.loaded = true;
        this.error = payload.message || "Unknown error from Monica API.";
        this.updateDom(this.config.animationSpeed);
        break;

      default:
        break;
    }
  },
});
