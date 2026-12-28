# Development checklist

Ticked means built and working. The last section lists what has not been checked.

## Foundation
- [x] React, TypeScript, Vite, Tailwind; light and dark themes
- [x] Local database, validation, undo, trash, backup and restore
- [x] Supabase schema, row-level security, private file storage
- [x] Offline edits and two-way sync
- [x] Installable, works offline, asks before updating
- [x] Onboarding that can be skipped and adds no sample data

## Universes
- [x] Map with drag to move, animated travel, optional progress ring
- [x] Create, rename, recolour, reorder, archive, delete, restore
- [x] Sections: add, rename, resize, reorder, remove

## What lives inside
- [x] Goals: progress by feel or by numbers, milestones, steps
- [x] Projects and tasks, with recurrence
- [x] Notes: rich text, checklists, tags, images, files, links, pin, archive
- [x] Quick capture and inbox; turn a note into a task, goal or project and keep the note
- [x] Vision boards: free canvas and moodboard, linked to goals, projects and notes
- [x] Metrics with charts and table view
- [x] Finance: transactions, budgets, savings, recurring payments, several currencies
- [x] Calendar by month, week and day, per universe and overall
- [x] Journal with optional daily and weekly questions
- [x] Timeline and time tracking
- [x] Personal growth, life admin and life board (off until chosen)
- [x] Search
- [x] AI suggestions: editable, saved only on approval

## Checked by automated tests
- [x] Each record type round trips through the real SQL; accounts cannot see each other's rows or files
- [x] Sync conflicts, interrupted sync, edits made during sync
- [x] Main workflows in Chrome, on desktop and phone sizes, including offline
- [x] Sign-in, moving local data into an account and a second device, using the real Supabase client against a stand-in server
- [x] Automated accessibility scan of the main screens in both themes

## Not checked yet
- [ ] A live Supabase project: real sign-up emails, storage and hosted database
- [ ] The assistant function deployed, and an answer from a real AI provider
- [ ] Safari, Firefox, and installing on a physical phone
- [ ] A person using a screen reader
