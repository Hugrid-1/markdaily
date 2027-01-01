# Markdaily

Keep a daily journal in Obsidian, track habits and look back at individual
days. Your writing, goal values and media links stay in Markdown notes in
your vault.

[English](README.md) · [Русский](README.ru.md) · [Screenshots](#screenshots) · [Installation](#installation)

Markdaily follows Obsidian’s language. To choose English or Russian, go to
**Settings → Markdaily → Interface language**.

## Demos

### Write a daily note

Write in Markdown, preview the entry and pick a mood and an energy level.

![Typing a journal entry, previewing bold text and selecting Great and Charged](images/en/daily-note.gif)

### Explore a chart

Switch from two weeks to one, select a date and compare reading, walking
and mood. The table shows pages, kilometres and mood scores for that day.

![Changing the date range, selecting days and switching from lines to bars](images/en/charts.gif)

### Close the day

Save a moment you want to remember and watch the flame grow as your
streak reaches seven days.

![Saving a highlight and seeing the seven-day streak animation](images/en/close-day.gif)

## Screenshots

| Dashboard | Daily note |
| --- | --- |
| ![Search and date filters above recent journal entries](images/en/dashboard.png) | ![Daily entry with mood, energy and goal progress](images/en/day.png) |
| **Goals and wellbeing** | **Day calendar and goal summary** |
| ![Counters, a wake-up time, checkboxes and wellbeing scales](images/en/day-goals.png) | ![A month of closed, open and missing entries with 29 December selected](images/en/calendar.png) |
| **Statistics overview** | **Chart details** |
| ![Three charts showing values for the same selected date](images/en/stats.png) | ![Reading, walking and mood compared with their values for 29 December](images/en/comparison.png) |

## Features

- **Daily notes** — write in Markdown, attach photos and record voice notes.
  Animated faces and batteries let you log mood and energy on five-point scales.
- **Day summary** — save a highlight and review your progress. The ring
  shows how many goals you completed. The flame has nine levels based on
  consecutive days closed, from one day to a full year. Reduced motion
  skips the animation.
- **Day template** — point Settings → Day template at a note in your vault
  and every new day starts with its body: `{{date}}`, `{{weekday}}`,
  `{{month}}`, `{{year}}`, `{{time}}` and `{{date:YYYY-MM-DD}}` placeholders
  are rendered; falls back to the core Daily Notes template when enabled.
  Day notes are created lazily — browsing a date never creates an empty
  file; the note appears with your first edit.
- **Readable notes** — new day notes keep a human-written body: your
  highlight appears as a quote at the top, your text right below, and
  Media / Goals / Wellbeing sections are generated from the day's data
  (native Obsidian checkboxes, wiki-link embeds, mood and energy lines).
  Disable the plugin and the note is still a perfectly readable journal.
  Existing notes keep their original shape; the feature can be turned off
  in Settings.
- **Goals and trackers** — binary check-offs, time/currency/enum trackers,
  counters with targets, and long-term goals with deadlines, pace projection
  and milestones. Schedules: daily, specific weekdays or N times per week.
  «Not today» skips and goal revisions (a target change applies from a date)
  keep history and streaks honest. Values logged before a goal's start date
  (backfill) count toward charts, streaks and the day ring. Time check-offs
  are picked on a clock dial or typed, and every time follows the plugin-wide
  «Time format» setting: 24-hour or AM/PM.
- **Statistics** — one date range controls the calendar, goal summary and
  charts. Choose 7, 14, 30 or 90 days, a year or all time. Pick a date on
  the calendar to see the same day across charts or jump to the note.
- **Chart details** — open a goal from the collapsible summary, even if
  you haven’t made a chart for it. Compare up to three series as lines
  or bars. When units differ, each series uses its own peak as 100%.
  The table keeps the original units.
- **Chart layout** — add, edit, duplicate, move, resize, hide or remove
  charts in **Customize**. Save the layout with **Done** or discard your
  changes with **Cancel**.
- **Gallery** — day cards with photo mosaics, a masonry photo feed grouped by
  date, a year mosaic, and a fullscreen lightbox with swipe and zoom.
- **Navigation** — in-plugin screen history with a sticky Back/Home header,
  scroll restore and directional transitions.

## Installation

From the Obsidian community plugins directory (once listed): search for
**Markdaily** in Settings → Community plugins.

Manually:

1. Download `main.js`, `manifest.json` and `styles.css` from the
   [latest GitHub release](https://github.com/Hugrid-1/markdaily/releases/latest).
2. Put them into `<vault>/.obsidian/plugins/markdaily/`.
3. Enable **Markdaily** in Settings → Community plugins.

## Data format

Days live in `Journal/YYYY/MM/YYYY-MM-DD.md` (folder is configurable):

```yaml
---
djp_version: 2
djp_date: 2026-11-23
djp_goals:
  wakeup: "07:30"
  workout: 3
  no_smoking: true
djp_media:
  photos:
    - "![[attachments/2026/11/2026-11-23_080000_photo.jpg]]"
  audio:
    - link: "![[attachments/2026/11/2026-11-23_080500_voice.webm]]"
      duration: 42
      createdAt: "2026-11-23T08:05:00.000Z"
djp_meta:
  createdAt: "2026-11-23T08:00:00.000Z"
  updatedAt: "2026-11-23T08:05:00.000Z"
---

Free-form journal text.
```

New notes (1.0.6+) also carry generated sections in the body, marked with
invisible HTML comments and regenerated on every save — your own text
always stays at the top, untouched:

```markdown
> 💡 «The highlight of the day»

Your journal text.

<!-- markdaily:media -->
## Media
![[attachments/2026/11/2026-11-23_080000_photo.jpg]]

<!-- markdaily:goals -->
## Goals and trackers
- [x] 💪 Morning workout
- [x] 💧 Water — 4/4

<!-- markdaily:readable -->
```

All plugin state lives in frontmatter and wiki-links. If you disable or
remove the plugin, every note remains an ordinary Markdown file: text, goal
values and media links stay in place. Goal keys in `djp_goals` are stable
identifiers, not display names, so renaming a goal never breaks history.
Mood and energy are stored as system goal values `djp_mood` and `djp_energy`
(numbers 1–5).

Goal configuration is stored in `Journal/config/goals.md`, chart
configuration and dashboard layout in `Journal/config/stats.md` — both as
readable frontmatter you can edit by hand. (Versions 1.0.5 and earlier used
`Journal/_config/`, which sync services often skip; the plugin moves the
files to `config/` on first run and still reads the old path.)

Photos and audio are copied into `attachments/YYYY/MM/`. Deleting media
offers «unlink from day» (the file stays) and «delete file» (the plugin
checks for other Markdown references and moves the file to the Obsidian
trash).

## Mobile

`isDesktopOnly` is `false`. Photo capture uses a file input (with camera
capture where the platform supports it) and audio recording uses
MediaRecorder; when the WebView denies microphone access, the plugin falls
back to importing an `audio/*` file. The UI is designed for 360 px logical
width with 44 px touch targets; swipe and long-press are Pointer Events.

## Development

```bash
npm install
npm run dev        # watch build of main.js
npm run build      # typecheck + tests + production bundle
npm test           # unit tests (Vitest)
npm run lint       # official Obsidian plugin guidelines (eslint-plugin-obsidianmd)
```

## License

[MIT](LICENSE). Bundled dependencies: React and ReactDOM
([MIT](https://github.com/facebook/react/blob/main/LICENSE)).
