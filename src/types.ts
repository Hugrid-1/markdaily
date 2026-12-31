export type GoalType = "binary" | "counter" | "tracker" | "goal";
export type BinaryInput = "toggle" | "time";
export type GoalStatus = "active" | "done" | "archived";
export type TrackerFormat = "number" | "time" | "money" | "enum";
/** How times of day are shown and entered. Values are always stored as 24-hour `HH:MM`. */
export type TimeFormat = "24h" | "12h";

export type GoalSchedule =
  | { kind: "daily" }
  | { kind: "weekdays"; days: number[] }
  | { kind: "timesPerWeek"; times: number };

/** Norm values valid from `from` (ISO date) onward; null `from` = base
 * revision covering everything before the first dated revision. */
export interface GoalRevision {
  from: string | null;
  target: number | null;
  schedule: GoalSchedule;
}

/** Named cumulative target of a long-term goal (type "goal"). */
export interface GoalMilestone {
  target: number;
  label: string;
}

export interface Goal {
  id: string;
  name: string;
  type: GoalType;
  input: BinaryInput;
  target: number | null;
  step: number | null;
  unit: string;
  icon: string;
  color: string;
  note: string;
  status: GoalStatus;
  schedule: GoalSchedule;
  format: TrackerFormat;
  enumValues: string[];
  currency: string;
  deadline: string | null;
  /** Date the goal started counting (ISO); null = unknown legacy goal,
   * falls back to createdAt at load time. */
  start: string | null;
  /** Norm revisions; top-level target/schedule always equal the last
   * revision. Missing revisions = base revision for all dates. */
  revisions: GoalRevision[];
  /** Milestones of a long-term goal, sorted by target. */
  milestones: GoalMilestone[];
  system: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type GoalValue = boolean | number | string;
export type GoalValues = Record<string, GoalValue>;

export interface AudioEntry {
  link: string;
  duration: number | null;
  createdAt: string;
  title: string | null;
  tags: string[];
}

export interface DayData {
  date: string;
  body: string;
  goals: GoalValues;
  /** Goal ids explicitly skipped on this day («Не сегодня»). */
  skips: string[];
  photos: string[];
  audio: AudioEntry[];
  closedAt: string | null;
  mood: number | null;
  energy: number | null;
  /** Optional «Главный момент дня», normalized (trim, empty → null). */
  highlight: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ChartType = "heatmap" | "line" | "bar" | "ring";
export type ChartPeriod = "week" | "month" | "year" | "all" | "custom";
export type ChartAggregation = "sum" | "avg" | "max" | "streak";

export type ChartMetric = ChartAggregation | "min" | "days" | "percent" | "recorded" | "mode" | "progress";
export type ChartSize = "1x1" | "2x1" | "2x2";

export interface Chart {
  metric?: ChartMetric;
  compare?: { goalId: string; color: string | null }[];
  showDelta?: boolean;
  showTarget?: boolean;
  showValues?: boolean;
  showMean?: boolean;
  smooth?: boolean;
  markers?: boolean;
  hidden?: boolean;
  size?: ChartSize;
  id: string;
  goalId: string;
  title: string;
  type: ChartType;
  period: ChartPeriod;
  periodDays: number | null;
  aggregation: ChartAggregation;
  color: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DesktopRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ChartLayout {
  chartId: string;
  desktop: DesktopRect;
  mobileOrder: number;
}

export interface JournalSettings {
  /** Interface language: auto follows the Obsidian app language. */
  language: "auto" | "ru" | "en";
  /** Clock display format for times of day (24-hour or AM/PM). */
  timeFormat: TimeFormat;
  /** Vault path to the day-note template; empty = no custom template. */
  dayTemplate: string;
  /** Generated sections (Медиа/Цели/Самочувствие) in the body of NEW day
   * notes; existing notes keep their original shape. */
  readableNotes: boolean;
  journalFolder: string;
  attachmentsFolder: string;
  accentColor: string;
  hapticsEnabled: boolean;
  reduceMotion: boolean;
  editorSize: EditorSize;
  editorMode: EditorMode;
  daySections: DaySectionsPreference;
  /** Hide completed goals from the editable day list (read-only days
   * always show everything). */
  hideCompletedGoals: boolean;
}

export type DayStatus = "loading" | "ready" | "saving" | "error";

export interface DayState {
  date: string;
  data: DayData | null;
  status: DayStatus;
  error: string | null;
  /** The day note does not exist yet — the file is created on the first
   * edit (lazy day). */
  virtual?: boolean;
}

export type EditorSize = "collapsed" | "normal" | "expanded";

export type EditorMode = "edit" | "live" | "preview";

export type DaySectionId = "media" | "goals" | "wellbeing";

/** true = section is collapsed in the editable day; UI preference only. */
export interface DaySectionsPreference {
  media: boolean;
  goals: boolean;
  wellbeing: boolean;
}

export interface GoalCardValue {
  goalId: string;
  icon: string;
  color: string;
  display: string;
  completed: boolean;
}

export interface DayCardData {
  date: string;
  path: string;
  values: GoalValues;
  photos: string[];
  excerpt: string;
  preview: string;
  updatedAt: string;
  closed: boolean;
}

/** Lightweight per-day summary for the year mosaic. */
export interface YearDaySummary {
  date: string;
  photoCount: number;
  /** First photo link of the day (thumbnail source), if any. */
  firstPhoto: string | null;
  mood: number | null;
  energy: number | null;
  closed: boolean;
  highlight: string | null;
  /** Completed / scheduled goals for the day (active non-system goals). */
  goalsCompleted: number;
  goalsTotal: number;
}

export interface DashboardState {
  query: string;
  fromDate: string | null;
  toDate: string | null;
  results: DayCardData[];
  totalDates: string[];
  loadedCount: number;
  loading: boolean;
  scanning: boolean;
  error: string | null;
}

export interface GalleryState {
  year: number | null;
  month: number | null;
  query: string;
  results: DayCardData[];
  totalDates: string[];
  loadedCount: number;
  loading: boolean;
  scanning: boolean;
  error: string | null;
}

export interface AppSnapshot {
  settings: JournalSettings;
  goals: Goal[];
  charts: Chart[];
  layouts: ChartLayout[];
  selectedDate: string;
  today: string;
  day: DayState | null;
  gallery: GalleryState;
  dashboard: DashboardState;
  statsReady: boolean;
  statsVersion: number;
}
