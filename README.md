# Digital FTE — Personal AI Employee (Gold Tier)

> *Your life and business on autopilot. Local-first, agent-driven, human-in-the-loop.*

A fully autonomous AI Employee built on **Claude Code + Obsidian + MCP Servers** for Hackathon 0: Building Autonomous FTEs in 2026.

**Tier: Gold (Autonomous Employee)**

---

## What It Does

| Capability | Status |
|-----------|--------|
| Gmail monitoring & task creation | ✅ Live |
| LinkedIn post drafting + HITL approval | ✅ Live |
| Facebook posting via Meta Graph API | ✅ Live |
| Odoo Community accounting (Docker) | ✅ Live |
| Weekly CEO Briefing (auto-generated) | ✅ Live |
| Ralph Wiggum autonomous loop | ✅ Live |
| Human-in-the-Loop approval pipeline | ✅ Live |
| Comprehensive audit logging | ✅ Live |
| Graceful degradation on failures | ✅ Live |

---

## Architecture

```
External Sources (Gmail, Facebook, Odoo)
        ↓
Perception Layer (Python Watchers)
        ↓
Obsidian Vault (Local Markdown — Dashboard, Tasks, Plans)
        ↓
Reasoning Layer (Claude Code + Agent Skills)
        ↓
HITL Gate (Pending_Approval → Approved)
        ↓
Action Layer (MCP Servers: Gmail, Odoo, Social)
        ↓
Logging (Logs/, Briefings/)
```

**MCP Servers:**
- `gmail-mcp` — Send/draft/search emails via Gmail API
- `odoo-mcp` — Odoo Community JSON-RPC (invoices, customers, accounting summary)
- `social-mcp` — Facebook, Instagram, Twitter posting + summaries

**Agent Skills (13 total):**
`dashboard-manager` · `gmail-watcher` · `create-plan` · `hitl-approval` · `linkedin-post` · `send-email` · `task-scheduler` · `facebook-post` · `instagram-post` · `twitter-post` · `odoo-accounting` · `ceo-briefing` · `ralph-wiggum`

---

## Setup

### Prerequisites
- Claude Code (Pro subscription)
- Obsidian v1.10.6+
- Node.js v24+ LTS
- Python 3.13+
- Docker Desktop

### 1. Clone the repo
```bash
git clone https://github.com/YOUR_USERNAME/AI_Employee_Vault
cd AI_Employee_Vault
```

### 2. Configure credentials
```bash
cp .env.example .env
# Edit .env with your credentials
```

Required credentials:
- Gmail OAuth (Client ID, Secret, Refresh Token)
- Odoo (URL, DB name, username, password)
- Facebook Page Token + Page ID
- Instagram Account ID (optional)
- Twitter API keys (optional)

### 3. Install MCP server dependencies
```bash
cd gmail-mcp && npm install && cd ..
cd odoo-mcp && npm install && cd ..
cd social-mcp && npm install && cd ..
```

### 4. Start Odoo (optional)
```bash
cd odoo-docker
docker compose up -d
# Visit http://localhost:8069 → create database → install Invoicing module
```

### 5. Open vault in Obsidian
Open `AI_Employee_Vault/` as an Obsidian vault.

### 6. Start Claude Code
```bash
cd AI_Employee_Vault
claude
```

---

## Security

- All credentials stored in `.env` (gitignored — never committed)
- `DRY_RUN=false` only when credentials are verified
- Every external action requires HITL approval (file-based gate)
- Full audit log in `/Logs/`
- `.env.example` provided with placeholder values

---

## Demo Video

[Link to demo video — 5-10 minutes showing end-to-end flows]

---

## Tier Declaration

**Gold Tier — Autonomous Employee**

All Gold requirements completed:
1. ✅ Full cross-domain integration (Personal + Business)
2. ✅ Odoo Community self-hosted via Docker + MCP (JSON-RPC)
3. ✅ Facebook posting + summary via Meta Graph API
4. ✅ Instagram + Twitter skills (built, credential-ready)
5. ✅ Multiple MCP servers (Gmail, Odoo, Social)
6. ✅ Weekly CEO Briefing with accounting data
7. ✅ Error recovery + graceful degradation
8. ✅ Comprehensive audit logging
9. ✅ Ralph Wiggum autonomous loop (Stop hook)
10. ✅ All functionality implemented as Agent Skills

---

*Built for Panaversity Hackathon 0 — March 2026*
