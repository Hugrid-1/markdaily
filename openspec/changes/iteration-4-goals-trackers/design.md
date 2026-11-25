# Design: iteration-4-goals-trackers

## Context

Модель: `Goal` (binary/counter/tracker/goal; daily/weekdays/timesPerWeek;
active/done/archived) в frontmatter `goals.md`; дневные значения в
`djp_goals` каждой заметки; настроение/энергия — системные псевдоцели
`goals/system.ts`. `goalIsCompleted` (`goals/normalize.ts`) считает
`goal` выполненным при любом значении > 0 — это утечка в дневной ratio
(`DaySummary.longTermDone`, годовая мозаика `yearSummaries`). Проценты в
`stats/calculate.ts` уже исключают незапланированные дни, но дневные экраны
считают `completed/activeGoals.length` без расписания. `statsEntries` —
`Map<date, GoalValues>` в store, кэши инвалидируются `statsVersion`.
Навигация Итерации 3 (`src/navigation`) даёт push/back и sticky-шапку —
детальная страница цели встраивается в неё. `monthCalendarMatrix` —
понедельник. Read-only день уже показывает статические факты.

## Goals / Non-Goals

Goals: одна формула дня для всех экранов; честная история (ревизии с даты);
быстрый ввод; «Не сегодня»; полная страница цели; масштабируемость без групп
(лимиты).

Non-Goals: группы/категории целей; пауза цели; timesPerMonth; интервалы дат;
шаблоны и дублирование; массовые действия дня; план-заметка; напоминания;
задачи и перенос; AI-аналитика.

## Решения

### 1. Ревизии нормативов

`Goal` получает `revisions: GoalRevision[]`, `GoalRevision = { from: string
| null; target: number | null; schedule: GoalSchedule }`. Топ-поля цели
(`target`, `schedule`) всегда равны последней ревизии (источник правды для
редактора). `resolveGoalOn(goal, date)` (чистая функция в новом
`src/goals/revisions.ts`) возвращает копию цели с полями последней ревизии,
у которой `from <= date`; ревизии с `from: null` покрывают всё прошлое.
Нормализация: цель без `revisions` → `[{ from: null, ...current }]`; при
первом изменении создаётся запись `{ from: today, ...new }` — история до
сегодня остаётся на базовой ревизии. Изменение только note/icon/color
ревизию не создаёт. Уникальность ревизий: последовательные одинаковые
target+schedule схлопываются. Тип/`unit`/`format`/`input`/`enumValues`
замораживаются при наличии значений (store знает наличие через
`statsEntries`), в редакторе поля disabled с подсказкой.

### 2. Дата старта

`Goal.start: string | null`; нормализация: пусто → дата `createdAt`.
Движок и вся статистика пропускают даты `< start` как незапланированные.
Additive: старые конфиги получают старт из createdAt автоматически.

### 3. «Не сегодня» (skips)

`DayData.skips: string[]` (id целей) в `djp_meta.skips`, additive; пустой
массив не сериализуется (byte-совместимость); deep-copy во всех clone/map
путях. `store.toggleGoalSkip(date, goalId)` через `applyDayMutation`.
Семантика в движке и статистике: skipped ⇒ день для цели как
незапланированный; `timesPerWeek` недели считают только выполненные.

### 4. Единый движок дня

`src/goals/day-completion.ts`:

```ts
interface DayCompletion {
  planned: number; completed: number; ratio: number;
  plannedGoals: Goal[]; uncompleted: Goal[]; skippedIds: string[];
}
dayCompletion(goals: Goal[], data: Pick<DayData, "date" | "goals" | "skips">): DayCompletion
```

Только `status: active && !system && type !== "goal"`; дата ≥ `start`;
расписание по `resolveGoalOn`; skip-исключение. Потребители: `DayCover`
(данные прокидывает DayScreen), `DaySummary`/`DaySummaryBody`,
`DayCloseModal`, `flameTier` (ratio приходит из движка), `GoalsSection`
(заголовок «X из Y»), `yearSummaries`, `overallSummary`.

### 5. Долгосрочные цели

- Дневные карточки: значение дня (`+N` при числовом вводе) + кумулятив:
  `store.longTermTotals(): Record<goalId, {total, today}>`, кэш по
  statsVersion; карточка рендерит «сегодня +2 · всего 128 из 300».
- Значок достижения: `store.longTermCompletionDate(goalId): string | null`
  (первая дата, когда кумулятив ≥ target), кэш по statsVersion;
  `DaySummary` показывает badge только для `completionDate === data.date`;
  системная логика не полагается на `goalIsCompleted` для type `goal`.
- `goalProgress` расширяется: `overdueDays` (дедлайн в прошлом и объём не
  достигнут), `projectedFinish` (`today + ceil(remaining/recentPace)` при
  pace > 0), `onTrack === false` сохраняется. `GoalsPage` для overdue —
  chip «просрочено на N дн.» + действия «Продлить дедлайн» (модалка с
  датой; валидация прошлого дедлайна допускает продление) и «Закрыть цель»
  (`setGoalStatus("done")`).
- Вехи: `Goal.milestones: { target: number; label: string }[]` (≤ 10,
  target > 0, отсортированы). Редактор — секция для type `goal`. Прогресс
  на детальной странице по кумулятиву.

### 6. Общая сводка статистики

`overallSummary` переписывается на движок: `perfectStreak` (дни с
planned ≥ 1 && completed === planned; сегодняшние незаполненные
запланированные не рвут серию — серия считается по вчерашнему дню как в
текущем стрике), `journalStreak` (подряд дни, присутствующие в
`statsEntries`), `completionPercent` — движок за 30 дней. `StatsScreen`
показывает обе метрики вместо одной «общий стрик».

### 7. Статистика: ревизии/старт/скипы

`calculate.ts`: внутренний helper `goalOn(goal, date)` = `resolveGoalOn` +
старт-фильтр; `overallCompletionPercent`, `currentStreak`/`weeklyStreak`,
`makeBuckets`/`calculateChart`, `heatmap*`, `wellbeingCorrelation`
принимают опциональный `skips: ReadonlyMap<string, ReadonlySet<string>>` и
используют `goalOn`. Store держит `statsSkips` рядом с `statsEntries`
(заполняется тем же индексом) и `calculationVersion` инвалидирует кэши как
сейчас.

### 8. Быстрый ввод и карточки

`GoalValuePanel` (модалка по образцу `TimePickerPanel`): numeric input
(`inputMode="decimal"`), чипы `step / 5·step / 10·step` (округление до
целого при целочисленном step), кнопка «Цель» для counter (set target),
Save/Отмена. Тап по значению/кольцу открывает панель; `+/−` остаются.
Точки недели: `store.timesPerWeekProgress(): Record<goalId, {done,
required}>` (кэш statsVersion), рендер в карточке. Стрик:
`store.goalStreaks(): Record<goalId, number>` (кэш statsVersion) →
DayScreen → `GoalsSection` → карточка (≥ 3 → `🔥 N`).

### 9. Порядок выполненных

`GoalsSection`: сортировка `completed ? 1 : 0` стабильно по `order`;
настройка `hideCompletedGoals` (settings, default false) скрывает их в
редактируемом дне; read-only показывает всё. CSS — плавный FLIP не
требуется, достаточно анимации перемещения через `djp-enter`.

### 10. Безопасный enum

`store.enumValueUsage(goalId): Record<value, count>` — скан `statsEntries`
по строковым значениям цели (кэш statsVersion). Редактор: удаление/переименование
используемого значения блокируется с текстом «значение встречается в N
записях — архивируйте цель и создайте новую»; свободные значения
редактируются. Тап-удаление в чипе заменяется явной кнопкой `✕` с guard.

### 11. Лимиты

`GOALS_SOFT_LIMIT = 25`, `GOALS_HARD_LIMIT = 100` в `constants.ts`.
Create: активных ≥ 25 → hint в форме; ≥ 100 → блокировка кнопки с
объяснением. Проверка по snapshot без асинхронности.

### 12. Детальная страница цели

Новый screen `goal-detail` в навигации Итерации 3 (entry с `goalId`),
view `GOAL_DETAIL_VIEW_ID` регистрируется в `main.ts` по образцу
`goals-view.tsx`; `GoalsPage` тап по строке → `nav.push({screen:
"goal-detail", goalId})`, кнопка ✎ → редактор. Содержимое: stat-чипы
(30d %, streak, best series — `longestStreak` уже есть в calculate.ts,
экспортировать), heatmap (`Heatmap` на `store.goalHistory(goalId).points`,
120 дней), месячные столбцы (`BarChart` на buckets месяца),
история значений (последние 90 непустых, date + `goalValueDisplay`),
список ревизий, вехи, действия. Удаление — `store.deleteGoal(goalId)`
(confirm-модалка «значения в заметках сохранятся»); цель убирается из
`goals.md`, значения дней остаются.

### 13. Формат и совместимость

Все новые поля additive, `SCHEMA_VERSION = 2` не меняется. Round-trip
тесты: legacy цель → ревизия по умолчанию; смена target → две ревизии;
skips round-trip; deep-copy skips в clone путях (по образцу audio tags).

## Risks

- Сигнатуры `calculate.ts` меняются (optional params) — покрыть тестами
  до рефактора UI.
- `resolveGoalOn` обязан быть дешёвым (вызов на каждый день × цель) —
  мемоизация по `goalId|date` не нужна при малых списках, но функции чистые
  и без аллокаций тяжёлых структур.
- Годовая мозаика перейдёт на движок — клетки «есть запись/настроение» не
  должны регрессировать (тест на 4 состояния).
- Показ «идеального дня» меняет значение существующей карточки сводки —
  обновить подписи (`общий стрик` → две метрики), чтобы не ввести
  путаницу.
