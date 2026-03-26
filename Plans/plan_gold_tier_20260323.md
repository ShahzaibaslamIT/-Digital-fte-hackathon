---
created: 2026-03-23
tier: Gold
status: in_progress
priority: High
---

# Plan: Gold Tier — Autonomous Employee

## Objective
Implement all Gold Tier requirements on top of the completed Silver Tier foundation.

## Eisenhower Prioritization

### Urgent + Important (Do First)
1. Odoo Docker Compose + Odoo MCP server (core accounting integration)
2. Social Media MCP server (Facebook, Instagram, Twitter)
3. Ralph Wiggum stop hook (autonomous loop — required for Gold)

### Important + Not Urgent (Schedule)
4. CEO Briefing skill + weekly audit
5. All Agent Skills (facebook-post, instagram-post, twitter-post, odoo-accounting, ceo-briefing)
6. Comprehensive audit logging (JSON format)

### Nice to Have
7. Error recovery + graceful degradation enhancements
8. Update Dashboard, CLAUDE.md, Business_Goals.md

---

## Phase 1: Odoo Community (Docker + MCP)

- [ ] `odoo-docker/docker-compose.yml` — Odoo 17 Community + PostgreSQL
- [ ] `odoo-mcp/index.js` — MCP server with JSON-RPC tools:
  - `odoo_get_invoices`, `odoo_create_invoice`, `odoo_get_customers`
  - `odoo_search_records`, `odoo_create_record`, `odoo_get_transactions`
- [ ] `odoo-mcp/package.json`
- [ ] `.claude/skills/odoo-accounting/SKILL.md`
- [ ] Register `odoo` MCP in `.claude/settings.json`

## Phase 2: Social Media MCP (Facebook + Instagram + Twitter)

- [ ] `social-mcp/index.js` — unified MCP server:
  - Facebook: `facebook_post`, `facebook_get_page_summary`
  - Instagram: `instagram_post`, `instagram_get_summary`
  - Twitter: `twitter_post`, `twitter_get_summary`
- [ ] `social-mcp/package.json`
- [ ] `.claude/skills/facebook-post/SKILL.md`
- [ ] `.claude/skills/instagram-post/SKILL.md`
- [ ] `.claude/skills/twitter-post/SKILL.md`
- [ ] Register `social` MCP in `.claude/settings.json`

## Phase 3: Ralph Wiggum Loop

- [ ] Stop hook in `.claude/settings.json` — intercepts exit, checks /Done
- [ ] `.claude/skills/ralph-wiggum/SKILL.md`

## Phase 4: CEO Briefing + Weekly Audit

- [ ] `.claude/skills/ceo-briefing/SKILL.md`
- [ ] `Briefings/` folder template
- [ ] Add to Task Scheduler (Sunday 23:00)

## Phase 5: Audit Logging + Error Recovery

- [ ] JSON audit log format in `/Logs/YYYY-MM-DD.json`
- [ ] Retry decorator in watchers
- [ ] Update `.env` with all new credential placeholders
- [ ] Update `CLAUDE.md` with Gold Tier skills

## Phase 6: Integration + Dashboard

- [ ] Update `Dashboard.md` to Gold Tier
- [ ] Update `Business_Goals.md` schedules
- [ ] Verify all MCP servers load in `.claude/settings.json`
