/* MagicMirror Module: MMM-MonicaCRM — node_helper.js
 *
 * Handles all server-side API communication with Monica CRM.
 * Runs in Node.js context; never exposed to the browser.
 *
 * All dates are handled as LOCAL calendar dates ("YYYY-MM-DD") so events land
 * on the correct day regardless of the mirror's UTC offset.
 */

const NodeHelper = require("node_helper");
const https = require("https");
const http = require("http");

const MAX_PAGES = 20; // safety cap: 20 pages * 100 contacts

// ─── Local date helpers ─────────────────────────────────────────────────────
function pad(n) {
  return String(n).padStart(2, "0");
}

function toLocalDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function startOfToday() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Pulls "YYYY-MM-DD" out of "1990-05-16", "1990-05-16 00:00:00" or
// "1990-05-16T00:00:00Z" without any timezone conversion.
function parseDateParts(raw) {
  if (!raw) return null;
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(String(raw));
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

module.exports = NodeHelper.create({

  // ─── Lifecycle ────────────────────────────────────────────────────────────
  start() {
    console.log("[MMM-MonicaCRM] node_helper started");
  },

  // ─── Socket Notification Handler ─────────────────────────────────────────
  socketNotificationReceived(notification, payload) {
    if (notification === "MONICA_FETCH") {
      this.fetchAllData(payload);
    }
  },

  // ─── Main Data Fetcher ────────────────────────────────────────────────────
  async fetchAllData(config) {
    try {
      const today = startOfToday();
      const lastDay = new Date(today);
      lastDay.setDate(today.getDate() + (config.daysToShow - 1));

      const range = {
        first: toLocalDateStr(today),
        last: toLocalDateStr(lastDay),
        today,
      };

      const [birthdays, reminders] = await Promise.all([
        this.fetchBirthdays(config, range),
        this.fetchReminders(config, range),
      ]);

      this.sendSocketNotification("MONICA_DATA", { birthdays, reminders });
    } catch (err) {
      console.error("[MMM-MonicaCRM] Fetch error:", err.message);
      this.sendSocketNotification("MONICA_ERROR", { message: err.message });
    }
  },

  // ─── Fetch: Birthdays inside the visible window ───────────────────────────
  async fetchBirthdays(config, range) {
    const contacts = await this.monicaGetAll(config, "/api/contacts");
    const results = [];

    for (const contact of contacts) {
      const bd = contact.birthdate;
      if (!bd || !bd.date) continue;

      const parts = parseDateParts(bd.date);
      if (!parts) continue;

      // Next occurrence of this month/day on or after today (local time)
      let occurrence = new Date(range.today.getFullYear(), parts.month - 1, parts.day);
      if (occurrence < range.today) {
        occurrence = new Date(range.today.getFullYear() + 1, parts.month - 1, parts.day);
      }

      const occursOn = toLocalDateStr(occurrence);
      if (occursOn < range.first || occursOn > range.last) continue;

      const yearKnown = !bd.is_year_unknown && !bd.is_age_based;
      results.push({
        name: contact.complete_name,
        occursOn,
        turning: yearKnown ? occurrence.getFullYear() - parts.year : null,
      });
    }

    results.sort((a, b) => a.occursOn.localeCompare(b.occursOn) || a.name.localeCompare(b.name));
    return results;
  },

  // ─── Fetch: Reminders inside the visible window ───────────────────────────
  async fetchReminders(config, range) {
    const reminders = await this.monicaGetAll(config, "/api/reminders");

    return reminders
      .map((r) => {
        const parts = parseDateParts(r.next_expected_date);
        return parts
          ? { title: r.title, occursOn: `${parts.year}-${pad(parts.month)}-${pad(parts.day)}` }
          : null;
      })
      .filter((r) => r && r.occursOn >= range.first && r.occursOn <= range.last)
      .sort((a, b) => a.occursOn.localeCompare(b.occursOn) || a.title.localeCompare(b.title));
  },

  // ─── Paginated GET: follows Monica's meta.last_page ───────────────────────
  async monicaGetAll(config, endpoint) {
    const all = [];
    let page = 1;
    let lastPage = 1;

    do {
      const sep = endpoint.includes("?") ? "&" : "?";
      const res = await this.monicaGet(config, `${endpoint}${sep}limit=100&page=${page}`);
      all.push(...(res.data || []));
      lastPage = (res.meta && res.meta.last_page) || 1;
      page += 1;
    } while (page <= lastPage && page <= MAX_PAGES);

    return all;
  },

  // ─── Core HTTP Helper ─────────────────────────────────────────────────────
  monicaGet(config, endpoint) {
    return new Promise((resolve, reject) => {
      let target;
      try {
        target = new URL(`${config.apiUrl.replace(/\/$/, "")}${endpoint}`);
      } catch (e) {
        return reject(new Error(`Invalid apiUrl: ${config.apiUrl}`));
      }

      const transport = target.protocol === "https:" ? https : http;

      const req = transport.request(
        {
          hostname: target.hostname,
          port: target.port || (target.protocol === "https:" ? 443 : 80),
          path: `${target.pathname}${target.search}`,
          method: "GET",
          headers: {
            Authorization: `Bearer ${config.apiToken}`,
            Accept: "application/json",
          },
        },
        (res) => {
          let body = "";
          res.on("data", (chunk) => (body += chunk));
          res.on("end", () => {
            if (res.statusCode < 200 || res.statusCode >= 300) {
              return reject(new Error(`Monica API returned ${res.statusCode} for ${target.pathname}`));
            }
            try {
              resolve(JSON.parse(body));
            } catch (e) {
              reject(new Error(`Failed to parse Monica API response: ${e.message}`));
            }
          });
        }
      );

      req.on("error", (e) => reject(e));
      req.setTimeout(30000, () => {
        req.destroy(new Error("Monica API request timed out"));
      });

      req.end();
    });
  },
});
