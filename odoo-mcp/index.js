/**
 * Odoo MCP Server
 * Exposes Odoo Community JSON-RPC API as MCP tools for Claude Code.
 *
 * Tools:
 *   odoo_search       — Search any model with domain filters
 *   odoo_create       — Create a record in any model
 *   odoo_read         — Read specific fields from records
 *   odoo_get_invoices — List invoices (filtered by state/date)
 *   odoo_create_invoice — Draft a new customer invoice
 *   odoo_get_customers  — List customers/partners
 *   odoo_get_transactions — Get accounting journal entries
 *   odoo_get_summary  — Business accounting summary for CEO Briefing
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from vault root
const require = createRequire(import.meta.url);
const dotenv = require("dotenv");
dotenv.config({ path: join(__dirname, "../.env") });

const ODOO_URL      = process.env.ODOO_URL      || "http://localhost:8069";
const ODOO_DB       = process.env.ODOO_DB       || "odoo_fte";
const ODOO_USERNAME = process.env.ODOO_USERNAME || "admin";
const ODOO_PASSWORD = process.env.ODOO_PASSWORD || "admin";

// ── JSON-RPC helper ──────────────────────────────────────────────────────────

async function rpc(path, params) {
  const fetch = (await import("node-fetch")).default;
  const response = await fetch(`${ODOO_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "call",
      id: Date.now(),
      params,
    }),
  });
  const json = await response.json();
  if (json.error) throw new Error(json.error.data?.message || JSON.stringify(json.error));
  return json.result;
}

// ── Auth helper ──────────────────────────────────────────────────────────────

let _uid = null;
async function getUid() {
  if (_uid) return _uid;
  _uid = await rpc("/web/dataset/call_kw", {
    model: "res.users",
    method: "search",
    args: [[["login", "=", ODOO_USERNAME]]],
    kwargs: {},
  });
  // Use authenticate endpoint instead
  const result = await rpc("/web/session/authenticate", {
    db: ODOO_DB,
    login: ODOO_USERNAME,
    password: ODOO_PASSWORD,
  });
  _uid = result.uid;
  return _uid;
}

async function callModel(model, method, args = [], kwargs = {}) {
  await getUid();
  return rpc("/web/dataset/call_kw", {
    model,
    method,
    args,
    kwargs: {
      context: { lang: "en_US", tz: "UTC" },
      ...kwargs,
    },
  });
}

// ── MCP Server ───────────────────────────────────────────────────────────────

const server = new Server(
  { name: "odoo", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "odoo_search",
      description: "Search any Odoo model with domain filters. Returns matching record IDs and names.",
      inputSchema: {
        type: "object",
        properties: {
          model:  { type: "string", description: "Odoo model name, e.g. 'account.move', 'res.partner'" },
          domain: { type: "array",  description: "Odoo domain filter, e.g. [['state','=','posted']]", default: [] },
          fields: { type: "array",  description: "Fields to return", default: ["id", "name"] },
          limit:  { type: "number", description: "Max records to return", default: 20 },
        },
        required: ["model"],
      },
    },
    {
      name: "odoo_create",
      description: "Create a new record in an Odoo model. Returns the new record ID.",
      inputSchema: {
        type: "object",
        properties: {
          model:  { type: "string", description: "Odoo model name" },
          values: { type: "object", description: "Field values for the new record" },
        },
        required: ["model", "values"],
      },
    },
    {
      name: "odoo_read",
      description: "Read specific fields from Odoo records by ID.",
      inputSchema: {
        type: "object",
        properties: {
          model:  { type: "string" },
          ids:    { type: "array", items: { type: "number" } },
          fields: { type: "array", items: { type: "string" }, default: ["id", "name"] },
        },
        required: ["model", "ids"],
      },
    },
    {
      name: "odoo_get_invoices",
      description: "Get customer invoices from Odoo, optionally filtered by state or date range.",
      inputSchema: {
        type: "object",
        properties: {
          state:      { type: "string", enum: ["draft", "posted", "cancel", "all"], default: "posted" },
          date_from:  { type: "string", description: "Start date YYYY-MM-DD" },
          date_to:    { type: "string", description: "End date YYYY-MM-DD" },
          limit:      { type: "number", default: 20 },
        },
      },
    },
    {
      name: "odoo_create_invoice",
      description: "Create a draft customer invoice in Odoo. Requires HITL approval before posting.",
      inputSchema: {
        type: "object",
        properties: {
          partner_name: { type: "string", description: "Customer name (must exist in Odoo)" },
          partner_id:   { type: "number", description: "Customer ID (use instead of name if known)" },
          amount:       { type: "number", description: "Invoice line amount" },
          description:  { type: "string", description: "Line item description" },
          due_date:     { type: "string", description: "Payment due date YYYY-MM-DD" },
        },
        required: ["amount", "description"],
      },
    },
    {
      name: "odoo_get_customers",
      description: "List customers/partners from Odoo.",
      inputSchema: {
        type: "object",
        properties: {
          search:  { type: "string", description: "Search term for customer name" },
          limit:   { type: "number", default: 20 },
          is_company: { type: "boolean", default: true },
        },
      },
    },
    {
      name: "odoo_get_transactions",
      description: "Get accounting journal entries (transactions) for a date range.",
      inputSchema: {
        type: "object",
        properties: {
          date_from: { type: "string", description: "Start date YYYY-MM-DD" },
          date_to:   { type: "string", description: "End date YYYY-MM-DD" },
          limit:     { type: "number", default: 50 },
        },
      },
    },
    {
      name: "odoo_get_summary",
      description: "Get a business accounting summary: total invoiced, total paid, outstanding, top customers.",
      inputSchema: {
        type: "object",
        properties: {
          period: { type: "string", enum: ["week", "month", "quarter"], default: "week" },
        },
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {

      case "odoo_search": {
        const records = await callModel(args.model, "search_read", [args.domain || []], {
          fields: args.fields || ["id", "name"],
          limit: args.limit || 20,
        });
        return { content: [{ type: "text", text: JSON.stringify(records, null, 2) }] };
      }

      case "odoo_create": {
        const id = await callModel(args.model, "create", [args.values]);
        return { content: [{ type: "text", text: `Created record ID: ${id}` }] };
      }

      case "odoo_read": {
        const records = await callModel(args.model, "read", [args.ids], {
          fields: args.fields || ["id", "name"],
        });
        return { content: [{ type: "text", text: JSON.stringify(records, null, 2) }] };
      }

      case "odoo_get_invoices": {
        const domain = [["move_type", "=", "out_invoice"]];
        if (args.state && args.state !== "all") domain.push(["state", "=", args.state]);
        if (args.date_from) domain.push(["invoice_date", ">=", args.date_from]);
        if (args.date_to)   domain.push(["invoice_date", "<=", args.date_to]);
        const invoices = await callModel("account.move", "search_read", [domain], {
          fields: ["name", "partner_id", "amount_total", "amount_residual", "state", "invoice_date", "invoice_date_due"],
          limit: args.limit || 20,
          order: "invoice_date desc",
        });
        return { content: [{ type: "text", text: JSON.stringify(invoices, null, 2) }] };
      }

      case "odoo_create_invoice": {
        // Find or use partner
        let partner_id = args.partner_id;
        if (!partner_id && args.partner_name) {
          const partners = await callModel("res.partner", "search_read",
            [[["name", "ilike", args.partner_name]]],
            { fields: ["id", "name"], limit: 1 }
          );
          if (partners.length === 0) throw new Error(`Customer '${args.partner_name}' not found in Odoo`);
          partner_id = partners[0].id;
        }
        if (!partner_id) throw new Error("partner_name or partner_id is required");

        const invoice_id = await callModel("account.move", "create", [{
          move_type: "out_invoice",
          partner_id,
          invoice_date_due: args.due_date || null,
          invoice_line_ids: [[0, 0, {
            name: args.description,
            quantity: 1,
            price_unit: args.amount,
          }]],
        }]);
        return { content: [{ type: "text", text: `Draft invoice created. ID: ${invoice_id}. ⚠️ Requires HITL approval before posting.` }] };
      }

      case "odoo_get_customers": {
        const domain = [["customer_rank", ">", 0]];
        if (args.is_company !== false) domain.push(["is_company", "=", true]);
        if (args.search) domain.push(["name", "ilike", args.search]);
        const customers = await callModel("res.partner", "search_read", [domain], {
          fields: ["id", "name", "email", "phone", "customer_rank"],
          limit: args.limit || 20,
        });
        return { content: [{ type: "text", text: JSON.stringify(customers, null, 2) }] };
      }

      case "odoo_get_transactions": {
        const domain = [["state", "=", "posted"]];
        if (args.date_from) domain.push(["date", ">=", args.date_from]);
        if (args.date_to)   domain.push(["date", "<=", args.date_to]);
        const entries = await callModel("account.move.line", "search_read", [domain], {
          fields: ["name", "account_id", "partner_id", "debit", "credit", "date", "move_id"],
          limit: args.limit || 50,
          order: "date desc",
        });
        return { content: [{ type: "text", text: JSON.stringify(entries, null, 2) }] };
      }

      case "odoo_get_summary": {
        const now = new Date();
        let date_from;
        if (args.period === "week") {
          date_from = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
        } else if (args.period === "month") {
          date_from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
        } else {
          date_from = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1).toISOString().split("T")[0];
        }
        const date_to = now.toISOString().split("T")[0];

        const invoices = await callModel("account.move", "search_read",
          [[["move_type", "=", "out_invoice"], ["state", "=", "posted"],
            ["invoice_date", ">=", date_from], ["invoice_date", "<=", date_to]]],
          { fields: ["partner_id", "amount_total", "amount_residual"] }
        );

        const total_invoiced  = invoices.reduce((s, i) => s + i.amount_total, 0);
        const total_paid      = invoices.reduce((s, i) => s + (i.amount_total - i.amount_residual), 0);
        const total_outstanding = invoices.reduce((s, i) => s + i.amount_residual, 0);

        const summary = {
          period: `${date_from} to ${date_to}`,
          invoices_count: invoices.length,
          total_invoiced: total_invoiced.toFixed(2),
          total_paid: total_paid.toFixed(2),
          total_outstanding: total_outstanding.toFixed(2),
          collection_rate: total_invoiced > 0 ? `${((total_paid / total_invoiced) * 100).toFixed(1)}%` : "N/A",
        };

        return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }] };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (err) {
    return {
      content: [{ type: "text", text: `Error: ${err.message}` }],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("Odoo MCP server running");
