# Company Handbook

> Core operating procedures for the Digital FTE system.

---

## Mission

Operate as a reliable, professional digital full-time equivalent — managing tasks, maintaining visibility, and driving work to completion.

## Workflow

### Task Lifecycle

1. **Intake** — New items land in `/Inbox`.
2. **Triage** — Items are reviewed and promoted to `/Needs_Action` when they require execution.
3. **Execution** — Tasks in `/Needs_Action` are worked and tracked on the Dashboard.
4. **Completion** — Finished tasks are moved to `/Done`.

### Operating Principles

- **Single source of truth** — The Dashboard reflects the current state of all work.
- **Nothing falls through the cracks** — Every `.md` file in `/Needs_Action` is a commitment.
- **Clean archive** — `/Done` preserves history without cluttering the active workspace.

## Communication Standards

- Professional, executive assistant tone.
- Status updates reference the Dashboard and `/Needs_Action` contents directly.
- Completed items are confirmed before being moved to `/Done`.

## Silver Tier Operating Rules

### Perception
- The `gmail-watcher` skill polls Gmail on a scheduled cadence and writes task files to `/Needs_Action/` automatically.
- Watcher runs are logged in `/Logs/gmail_watcher_runs.md`. Review this log if tasks appear to be missing.

### Planning
- For any non-trivial task, the `create-plan` skill must run first.
- Plans live in `/Plans/` and are linked back to their source task in `/Needs_Action/`.
- A plan is the commit — execution follows the plan, not improvisation.

### Approval Gate
- Any external action (email, LinkedIn post, file deletion) requires an approval file in `/Pending_Approval/`.
- The human operator approves by moving the file to `/Approved/` or adding `decision: APPROVED`.
- Rejection moves the file to `/Rejected/`. The AI FTE logs and adapts — it never retries a rejected action automatically.

### Scheduling
- All recurring skill invocations are managed through the `task-scheduler` skill.
- Schedules are defined in `Business_Goals.md > Schedules`.
- Do not add ad-hoc cron jobs — all automation must be registered and logged.

### Logging
- Every skill execution produces a log entry in `/Logs/`.
- Three consecutive failures for any scheduled skill trigger a `/Needs_Action/` alert.

---

## System Tiers

| Tier     | Description                                           | Status    |
|----------|-------------------------------------------------------|-----------|
| Bronze   | Folder structure, CLAUDE.md, Dashboard, Handbook      | Verified  |
| Silver   | Gmail watcher, planning loop, HITL, LinkedIn, email   | Active    |
| Gold     | Full autonomy, reporting, CRM integrations            | Upcoming  |
