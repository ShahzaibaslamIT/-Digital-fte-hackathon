---
status: active
created: 2026-03-18
source_task: ALL (/Needs_Action — 5 tasks)
priority: High
owner: AI FTE + Human Review
---

# Plan: Weekly Task Execution — 2026-03-18

**Created:** 2026-03-18
**Source:** All tasks in /Needs_Action
**Priority:** High
**Due:** ASAP (pitch deck is time-sensitive)

---

## Objective

Clear all 5 active tasks in /Needs_Action by executing high-value work first, archiving noise, and routing human-required actions through the correct channels. Deliver the pitch deck review and outreach email as primary outputs.

---

## Sub-Steps

| # | Action | Owner | Tool / Skill | Effort | Status |
|---|--------|-------|-------------|--------|--------|
| 1 | Review and finalize hackathon pitch deck | Human | Manual review | > 30 min | ☐ Pending |
| 2 | Copy LinkedIn post from /Done/ and publish manually | Human | linkedin.com | < 5 min | ☐ Pending |
| 3 | Fill in client name/details in Email_Draft and send | Human + AI | `send-email` skill + `hitl-approval` | 5–30 min | ☐ Pending |
| 4 | Archive stale Daraz feedback email (2023) | AI FTE | Move to /Done | < 5 min | ☐ Pending |
| 5 | Archive expired BarterHub OTP email | AI FTE | Move to /Done | < 5 min | ☐ Pending |

---

## Dependencies

```
Step 4 (independent)
Step 5 (independent)
Step 2 (independent — draft already in /Done/)
Step 3 → requires client details from Human → send-email → hitl-approval → gmail_send
Step 1 (independent — requires human access to pitch deck file)
```

---

## Risks & Unknowns

- ⚠ UNCLEAR — `Email_Draft_AI_Automation_Services.md`: No recipient name, email address, or specific client context provided. Human must supply before send-email skill can execute.
- ⚠ UNCLEAR — `Sample_Task_Review_Pitch_Deck.md`: No pitch deck file path referenced. Human must locate the actual deck file.
- `EMAIL_Your_Password_Reset_OTP_Code` — OTP expired (Nov 2025). Task has no action value. Safe to archive.
- `EMAIL_Your_Feedback` — Survey from June 2023. Stale. Safe to archive.

---

## Approval Required

- **Step 3** — Email send requires HITL approval via `hitl-approval` skill before `gmail_send` MCP call executes.
- **Step 1** — Pitch deck review is human-only. No AI action until human has reviewed.

---

## Completion Criteria

- [ ] Pitch deck reviewed and finalized
- [ ] LinkedIn post published manually
- [ ] Client email sent (after HITL approval)
- [ ] Stale emails archived to /Done/
- [ ] Dashboard updated via `dashboard-manager` skill
