# Accounting Log

| Timestamp            | Action                          | Result                     | Notes                                                                         |
| -------------------- | ------------------------------- | -------------------------- | ----------------------------------------------------------------------------- |
| 2026-03-23T17:22:00Z | odoo_get_summary(period="week") | ERROR — Connection refused | Odoo Docker not running. Start with: `cd odoo-docker && docker compose up -d` |
| 2026-03-23T21:30:00Z | odoo_get_summary(period="week") | SUCCESS                    | 1 invoice: INV/2026/00001 — Ali Ahmed — $93.60 posted, not_paid               |
