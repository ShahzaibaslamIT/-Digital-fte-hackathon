# Odoo Community — Local Setup

## Quick Start

```bash
cd odoo-docker
docker compose up -d
```

Then open http://localhost:8069 in your browser.

## First-Time Setup

1. Go to http://localhost:8069/web/database/manager
2. Create a new database:
   - Master Password: `odoo_pass_2026`
   - Database Name: `odoo_fte`
   - Email: your admin email
   - Password: choose a strong password
3. Install **Accounting** module from Apps menu
4. Add your company details in Settings → Companies

## Credentials for MCP Server

After setup, add to your `.env`:

```
ODOO_URL=http://localhost:8069
ODOO_DB=odoo_fte
ODOO_USERNAME=your_admin_email
ODOO_PASSWORD=your_admin_password
```

## Stop / Restart

```bash
docker compose down          # stop
docker compose up -d         # start again (data persists)
docker compose down -v       # WIPE all data (destructive)
```
