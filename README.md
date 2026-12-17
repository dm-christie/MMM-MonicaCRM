# MMM-MonicaCRM

A [MagicMirror²](https://magicmirror.builders/) module that shows a vertical, agenda-style view of upcoming [Monica CRM](https://www.monicahq.com/) birthdays and reminders.

```
TODAY      🔔 Call Sarah
Dec 17     🎂 James            turns 41
─────────────────────────────
TOMORROW   —
Dec 18
─────────────────────────────
Sat        🎂 Maria            turns 34
Dec 19     🔔 Send gift
```

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/YOUR_USERNAME/MMM-MonicaCRM.git
cd MMM-MonicaCRM
npm install
```

## Configuration

Add to `config/config.js`:

```js
{
  module: "MMM-MonicaCRM",
  position: "top_right",
  header: "Monica CRM",            // optional; omit for no header
  config: {
    apiUrl: "https://app.monicahq.com",
    apiToken: "YOUR_PERSONAL_ACCESS_TOKEN",

    daysToShow: 7,
    hideEmptyDays: false,
    maxEventsPerDay: 4,
    fadeFuture: true,
    showBirthdayAge: true,
  }
}
```

### Getting a Monica API token

1. Log in to your Monica instance.
2. Go to **Settings → API**.
3. Create a new token and paste it into `apiToken`.

### Options

| Option                  | Default           | Description                                                        |
|-------------------------|-------------------|--------------------------------------------------------------------|
| `apiUrl`                | `""`              | Base URL of your Monica instance                                   |
| `apiToken`              | `""`              | Monica Personal Access Token                                       |
| `updateInterval`        | `600000` (10 min) | How often to refresh data (ms)                                     |
| `animationSpeed`        | `1000`            | DOM update animation speed (ms)                                    |
| `showUpcomingBirthdays` | `true`            | Show birthdays                                                     |
| `showUpcomingReminders` | `true`            | Show reminders                                                     |
| `daysToShow`            | `7`               | Rolling window starting today (1–14)                               |
| `hideEmptyDays`         | `false`           | Only list days that have events (today is always shown)            |
| `maxEventsPerDay`       | `4`               | Extra events collapse into "+N more"                               |
| `fadeFuture`            | `true`            | Later days gradually dim so near-term items stand out              |
| `showBirthdayAge`       | `true`            | Show "turns N" when the contact's birth year is known              |

`birthdayDaysAhead`, `reminderDaysAhead`, `maxBirthdays`, `maxReminders`, `maxContacts` and `showRecentContacts` from the first version were removed: the visible window is now `daysToShow`, and the recent-contacts list is no longer part of this view.

## Readability choices

- **Date gutter on the left, events on the right**: the eye scans down one column of dates, then reads across.
- **"Today" and "Tomorrow"** replace weekday names for the first two rows; later rows show weekday + date.
- **Today is anchored** with an accent bar and brighter text.
- **Icons carry meaning, colour only reinforces it**, so it still reads at a distance or with colour-vision differences.
- **Empty days stay as a quiet dash** by default, so the timeline never has gaps in time; set `hideEmptyDays` to compress them.
- **Fading** reduces visual weight of later days; disable with `fadeFuture: false`.
- **Midnight refresh** keeps "Today" correct overnight.

## File structure

```
MMM-MonicaCRM/
├── MMM-MonicaCRM.js      # Frontend module (browser context)
├── node_helper.js        # Monica API calls (Node.js context)
├── MMM-MonicaCRM.css     # Styles
├── package.json
├── translations/en.json
└── README.md
```

## License

MIT
