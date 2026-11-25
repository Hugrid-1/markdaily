# Tasks

## 1. Артефакты

- [x] 1.1 Проверить `openspec validate iteration-4-goals-trackers --strict` и закоммитить артефакты change

## 2. Пакет 4A: данные и движок

- [x] 2.1 `Goal.start`, `Goal.revisions` в types/normalize (ревизия по умолчанию `{from: null}`; start = createdAt при отсутствии) + `GoalRevision` round-trip тесты (legacy, смена target → две ревизии, схлопывание одинаковых)
- [x] 2.2 `DayData.skips: string[]` в `djp_meta.skips`: normalize, round-trip только непустых, deep-copy в clone путях + тесты
- [x] 2.3 Чистый `src/goals/revisions.ts`: `resolveGoalOn(goal, date)` + unit-тесты (до/после смены target и расписания, несколько ревизий, отсутствие ревизий)
- [x] 2.4 Чистый `src/goals/day-completion.ts`: `dayCompletion` (расписание, старт, скипы, только binary/counter/tracker) + unit-тесты (незапланированная, пропущенная, 0 целей, согласованность с goalIsCompleted)
- [x] 2.5 `calculate.ts`: `goalOn` (resolve + start), skips-параметры в `overallCompletionPercent`/`currentStreak`/`weeklyStreak`/`makeBuckets`/`calculateChart`/`heatmap*`/`wellbeingCorrelation`; store держит `statsSkips` + тесты (target до/после, новый график без старт-точек, скип не рвёт стрик и не уменьшает норму недели)

## 3. Пакет 4A: UI корректности

- [x] 3.1 DayScreen/DayCover/GoalsSection/DaySummaryBody/DayCloseModal/flame переведены на `dayCompletion` (кольцо, заголовок секции, модалка, огонь)
- [x] 3.2 `yearSummaries` на движке (4 состояния клеток не регрессируют) + тест
- [x] 3.3 Трофик: `longTermCompletionDate` + badge только на дате достижения; `longTermTotals` для «сегодня +N · всего X из Y» в карточке дня
- [x] 3.4 `goalProgress`: overdueDays + projectedFinish; GoalsPage — «просрочено на N дн.» + «Продлить дедлайн»/«Закрыть цель»; редактор допускает продление прошлого дедлайна
- [x] 3.5 `overallSummary`: perfectStreak + journalStreak; StatsScreen показывает две метрики

## 4. Пакет 4B: ввод и список дня

- [x] 4.1 `GoalValuePanel` (прямой ввод, чипы step/×5/×10, «Цель»), тап по значению счётчика/трекера открывает панель; `+/−` остаются
- [x] 4.2 `store.toggleGoalSkip`, `timesPerWeekProgress`, `goalStreaks` (кэши по statsVersion) + тесты; чип «Не сегодня» на карточке, read-only «пропущено»
- [x] 4.3 Точки недели на карточке timesPerWeek; 🔥 стрик ≥ 3 на карточке из кэша
- [x] 4.4 Выполненные вниз списка + настройка `hideCompletedGoals` (settings-utils, default false); read-only показывает всё
- [x] 4.5 `store.enumValueUsage` + guard удаления/переименования используемых значений в редакторе (кнопка ✕ вместо тапа) + тесты
- [x] 4.6 Лимиты: hint ≥ 25 активных, блок при 100 (constants + редактор)

## 5. Пакет 4C: вехи, прогноз, детальная страница

- [x] 5.1 `Goal.milestones` (нормализация ≤ 10, сортировка) + редактор вех для type `goal` + тесты
- [x] 5.2 Детальная страница: screen `goal-detail` в навигации + view GOAL_DETAIL_VIEW_ID в main.ts; GoalsPage тап по строке → detail, ✎ → редактор
- [x] 5.3 Содержимое: stat-чипы (30d %, стрик, best series), heatmap 120 дней, месячные столбцы, история значений (90), список ревизий, прогресс вех; `store.goalHistory(goalId)`
- [x] 5.4 Действия: правка, архив/возобновить, закрыть (type goal), `store.deleteGoal` с confirm-модалкой («значения в заметках сохранятся») + тест на удаление без затирания дневных значений

## 6. Финал

- [x] 6.1 `tsc --noEmit`, `npm run build`, `vitest run`, `openspec validate --strict` — всё зелёное; существующие 90+ тестов не регрессируют
- [ ] 6.2 Коммиты по пакетам, деплой в тестовый vault, Android-архив `daily-journal-pro-iteration4.zip`, финальный отчёт
