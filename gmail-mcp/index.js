/**
 * Gmail MCP Server — AI Employee Vault (Silver Tier)
 *
 * Exposes three tools to Claude Code:
 *   gmail_send   — Send an email immediately (requires HITL approval before calling)
 *   gmail_draft  — Save a draft (safe, no send)
 *   gmail_search — Search the inbox and return matching messages
 *
 * Auth: OAuth 2.0 via environment variables (see .env.example)
 * Config: Registered in .claude/settings.json
 */

import "dotenv/config";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { google } from "googleapis";

// ── Auth ──────────────────────────────────────────────────────────────────────

function getGmailClient() {
  const oauth2 = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI || "urn:ietf:wg:oauth:2.0:oob"
  );
  oauth2.setCredentials({
    refresh_token: process.env.GMAIL_REFRESH_TOKEN,
  });
  return google.gmail({ version: "v1", auth: oauth2 });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeRawEmail({ to, subject, body, cc, bcc }) {
  const lines = [
    `To: ${to}`,
    cc ? `Cc: ${cc}` : null,
    bcc ? `Bcc: ${bcc}` : null,
    `Subject: ${subject}`,
    `Content-Type: text/plain; charset=utf-8`,
    ``,
    body,
  ]
    .filter(Boolean)
    .join("\r\n");

  return Buffer.from(lines)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function parseHeaders(headers) {
  const map = {};
  for (const h of headers) map[h.name] = h.value;
  return map;
}

// ── Tool Handlers ─────────────────────────────────────────────────────────────

async function handleGmailSend({ to, subject, body, cc, bcc }) {
  const gmail = getGmailClient();
  const raw = makeRawEmail({ to, subject, body, cc, bcc });
  const res = await gmail.users.messages.send({
    userId: "me",
    requestBody: { raw },
  });
  return {
    message_id: res.data.id,
    thread_id: res.data.threadId,
    status: "sent",
    to,
    subject,
  };
}

async function handleGmailDraft({ to, subject, body, cc, bcc }) {
  const gmail = getGmailClient();
  const raw = makeRawEmail({ to, subject, body, cc, bcc });
  const res = await gmail.users.drafts.create({
    userId: "me",
    requestBody: { message: { raw } },
  });
  return {
    draft_id: res.data.id,
    message_id: res.data.message?.id,
    status: "draft_saved",
    to,
    subject,
  };
}

async function handleGmailSearch({ query, max_results = 10 }) {
  const gmail = getGmailClient();
  const listRes = await gmail.users.messages.list({
    userId: "me",
    q: query,
    maxResults: max_results,
  });

  const messages = listRes.data.messages || [];
  const results = [];

  for (const msg of messages) {
    const detail = await gmail.users.messages.get({
      userId: "me",
      id: msg.id,
      format: "metadata",
      metadataHeaders: ["From", "To", "Subject", "Date"],
    });
    const h = parseHeaders(detail.data.payload?.headers || []);
    results.push({
      id: msg.id,
      from: h["From"],
      to: h["To"],
      subject: h["Subject"],
      date: h["Date"],
      snippet: detail.data.snippet,
    });
  }

  return { query, count: results.length, messages: results };
}

// ── MCP Server ────────────────────────────────────────────────────────────────

const server = new Server(
  { name: "gmail-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "gmail_send",
      description:
        "Send an email via Gmail. ONLY call this after a human has approved the action via the HITL workflow (file moved to /Approved).",
      inputSchema: {
        type: "object",
        properties: {
          to: { type: "string", description: "Recipient email address" },
          subject: { type: "string", description: "Email subject line" },
          body: { type: "string", description: "Plain-text email body" },
          cc: { type: "string", description: "CC address (optional)" },
          bcc: { type: "string", description: "BCC address (optional)" },
        },
        required: ["to", "subject", "body"],
      },
    },
    {
      name: "gmail_draft",
      description:
        "Save an email as a Gmail draft without sending. Safe to call without HITL approval.",
      inputSchema: {
        type: "object",
        properties: {
          to: { type: "string", description: "Recipient email address" },
          subject: { type: "string", description: "Email subject line" },
          body: { type: "string", description: "Plain-text email body" },
          cc: { type: "string", description: "CC address (optional)" },
          bcc: { type: "string", description: "BCC address (optional)" },
        },
        required: ["to", "subject", "body"],
      },
    },
    {
      name: "gmail_search",
      description:
        "Search the Gmail inbox using a query string (same syntax as Gmail search bar).",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              'Gmail search query, e.g. "is:unread is:important" or "from:client@example.com"',
          },
          max_results: {
            type: "number",
            description: "Maximum number of results to return (default: 10)",
          },
        },
        required: ["query"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;
    if (name === "gmail_send") result = await handleGmailSend(args);
    else if (name === "gmail_draft") result = await handleGmailDraft(args);
    else if (name === "gmail_search") result = await handleGmailSearch(args);
    else throw new Error(`Unknown tool: ${name}`);

    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  } catch (err) {
    return {
      content: [{ type: "text", text: `Error: ${err.message}` }],
      isError: true,
    };
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
