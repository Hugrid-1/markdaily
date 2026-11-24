# Tasks

## 1. Сверка спеков с реализацией

- [ ] 1.1 Сверить day-notes и day-screen с `src/data/day-schema.ts`, `src/data/journal-repository.ts`, `src/components/day/` — пути файлов, ключи frontmatter, закрытие/переоткрытие дня; исправить расхождения в дельтах
- [ ] 1.2 Сверить goals-trackers с `src/goals/` и `tests/goals.test.ts`, `tests/schedule.test.ts` — типы, расписание, статусы, миграцию `archived: true`; исправить расхождения
- [ ] 1.3 Сверить media с `src/data/media-service.ts`, `src/data/media-references.ts`, `src/components/media/` — захват, копирование, режимы удаления, drag-сортировку; исправить расхождения
- [ ] 1.4 Сверить statistics с `src/stats/` и `tests/stats.test.ts` — правила нормализации, агрегацию, автозамену `sum`, корреляцию; исправить расхождения
- [ ] 1.5 Сверить dashboard, gallery, obsidian-integration с `src/main.ts`, `src/settings/setting-tab.ts`, `src/views/`, `src/constants.ts` — команды, настройки, пагинацию; исправить расхождения

## 2. Валидация и полнота

- [ ] 2.1 Прогнать `openspec validate --strict` — все 8 дельт проходят без ошибок
- [ ] 2.2 Проверить полноту: каждая capability из proposal имеет `specs/<capability>/spec.md`, headline-функции v1.3.0 из README покрыты хотя бы одним requirement

## Workflow follow-up

- После ревью артефактов пользователем — заархивировать change
  (`openspec archive add-baseline-specs`), дельты станут `openspec/specs/*/spec.md`.
- После архивации сократить README до интро и ссылок на specs, чтобы не
  поддерживать два источника правды.
