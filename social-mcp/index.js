/**
 * Social Media MCP Server
 * Unified MCP server for Facebook, Instagram (via Meta Graph API), and Twitter/X (API v2).
 *
 * Tools:
 *   facebook_post          — Post to a Facebook Page
 *   facebook_get_summary   — Get Page insights / recent posts summary
 *   instagram_post         — Post image+caption to Instagram Business account
 *   instagram_get_summary  — Get recent posts and engagement summary
 *   twitter_post           — Post a tweet (X)
 *   twitter_get_summary    — Get recent tweets and engagement summary
 *
 * All tools respect DRY_RUN=true (logs intent, does not call APIs).
 * All write actions require HITL approval per CLAUDE.md Rule 5.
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

const require = createRequire(import.meta.url);
const dotenv = require("dotenv");
dotenv.config({ path: join(__dirname, "../.env") });

const DRY_RUN = process.env.DRY_RUN === "true";

// Meta (Facebook / Instagram)
const FB_PAGE_ID        = process.env.FACEBOOK_PAGE_ID       || "";
const FB_PAGE_TOKEN     = process.env.FACEBOOK_PAGE_TOKEN    || "";
const IG_ACCOUNT_ID     = process.env.INSTAGRAM_ACCOUNT_ID   || "";

// Twitter / X
const TWITTER_BEARER    = process.env.TWITTER_BEARER_TOKEN   || "";
const TWITTER_API_KEY   = process.env.TWITTER_API_KEY        || "";
const TWITTER_API_SECRET = process.env.TWITTER_API_SECRET    || "";
const TWITTER_ACCESS_TOKEN   = process.env.TWITTER_ACCESS_TOKEN    || "";
const TWITTER_ACCESS_SECRET  = process.env.TWITTER_ACCESS_SECRET   || "";

const GRAPH_BASE = "https://graph.facebook.com/v19.0";

// ── Helpers ──────────────────────────────────────────────────────────────────

async function fetchJson(url, options = {}) {
  const fetch = (await import("node-fetch")).default;
  const response = await fetch(url, options);
  const json = await response.json();
  if (json.error) throw new Error(json.error.message || JSON.stringify(json.error));
  return json;
}

function dryRunResponse(action, details) {
  return {
    content: [{
      type: "text",
      text: `[DRY_RUN] Would execute: ${action}\nDetails: ${JSON.stringify(details, null, 2)}`
    }]
  };
}

// OAuth1 signing for Twitter (simple HMAC-SHA1)
async function twitterOAuth1Header(method, url, bodyParams = {}) {
  const crypto = await import("crypto");
  const nonce = crypto.randomBytes(16).toString("hex");
  const timestamp = Math.floor(Date.now() / 1000).toString();

  const oauthParams = {
    oauth_consumer_key: TWITTER_API_KEY,
    oauth_nonce: nonce,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: timestamp,
    oauth_token: TWITTER_ACCESS_TOKEN,
    oauth_version: "1.0",
  };

  const allParams = { ...oauthParams, ...bodyParams };
  const sorted = Object.keys(allParams).sort()
    .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(allParams[k])}`)
    .join("&");

  const base = `${method}&${encodeURIComponent(url)}&${encodeURIComponent(sorted)}`;
  const sigKey = `${encodeURIComponent(TWITTER_API_SECRET)}&${encodeURIComponent(TWITTER_ACCESS_SECRET)}`;

  const signature = crypto.createHmac("sha1", sigKey).update(base).digest("base64");
  oauthParams.oauth_signature = signature;

  const header = "OAuth " + Object.keys(oauthParams).sort()
    .map(k => `${encodeURIComponent(k)}="${encodeURIComponent(oauthParams[k])}"`)
    .join(", ");

  return header;
}

// ── MCP Server ───────────────────────────────────────────────────────────────

const server = new Server(
  { name: "social", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // ── Facebook ──────────────────────────────────────────────────────────
    {
      name: "facebook_post",
      description: "Post a message to the configured Facebook Page. DRY_RUN safe. Requires HITL approval.",
      inputSchema: {
        type: "object",
        properties: {
          message: { type: "string", description: "Post content (max 63,206 chars)" },
          link:    { type: "string", description: "Optional URL to attach" },
        },
        required: ["message"],
      },
    },
    {
      name: "facebook_get_summary",
      description: "Get the last N posts and basic engagement from the Facebook Page.",
      inputSchema: {
        type: "object",
        properties: {
          limit: { type: "number", default: 5 },
        },
      },
    },

    // ── Instagram ─────────────────────────────────────────────────────────
    {
      name: "instagram_post",
      description: "Post an image with caption to the Instagram Business account. Requires a public image URL. DRY_RUN safe.",
      inputSchema: {
        type: "object",
        properties: {
          image_url: { type: "string", description: "Publicly accessible image URL" },
          caption:   { type: "string", description: "Post caption (hashtags welcome)" },
        },
        required: ["image_url", "caption"],
      },
    },
    {
      name: "instagram_get_summary",
      description: "Get recent Instagram posts and engagement summary.",
      inputSchema: {
        type: "object",
        properties: {
          limit: { type: "number", default: 5 },
        },
      },
    },

    // ── Twitter / X ───────────────────────────────────────────────────────
    {
      name: "twitter_post",
      description: "Post a tweet to Twitter/X. DRY_RUN safe. Requires HITL approval.",
      inputSchema: {
        type: "object",
        properties: {
          text:        { type: "string", description: "Tweet text (max 280 chars)" },
          reply_to_id: { type: "string", description: "Optional tweet ID to reply to" },
        },
        required: ["text"],
      },
    },
    {
      name: "twitter_get_summary",
      description: "Get recent tweets and engagement metrics from the configured account.",
      inputSchema: {
        type: "object",
        properties: {
          max_results: { type: "number", default: 10 },
        },
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {

      // ── Facebook Post ────────────────────────────────────────────────────
      case "facebook_post": {
        if (DRY_RUN) return dryRunResponse("facebook_post", args);
        if (!FB_PAGE_TOKEN || !FB_PAGE_ID) throw new Error("FACEBOOK_PAGE_TOKEN or FACEBOOK_PAGE_ID not set in .env");

        const body = new URLSearchParams({ message: args.message, access_token: FB_PAGE_TOKEN });
        if (args.link) body.append("link", args.link);

        const result = await fetchJson(`${GRAPH_BASE}/${FB_PAGE_ID}/feed`, {
          method: "POST",
          body,
        });
        return { content: [{ type: "text", text: `Facebook post published. Post ID: ${result.id}` }] };
      }

      // ── Facebook Summary ─────────────────────────────────────────────────
      case "facebook_get_summary": {
        if (!FB_PAGE_TOKEN || !FB_PAGE_ID) throw new Error("Facebook credentials not set");
        const limit = args.limit || 5;
        const data = await fetchJson(
          `${GRAPH_BASE}/${FB_PAGE_ID}/feed?fields=message,created_time,likes.summary(true),comments.summary(true)&limit=${limit}&access_token=${FB_PAGE_TOKEN}`
        );
        const posts = (data.data || []).map(p => ({
          message: (p.message || "").substring(0, 100),
          created: p.created_time,
          likes: p.likes?.summary?.total_count || 0,
          comments: p.comments?.summary?.total_count || 0,
        }));
        return { content: [{ type: "text", text: JSON.stringify(posts, null, 2) }] };
      }

      // ── Instagram Post ───────────────────────────────────────────────────
      case "instagram_post": {
        if (DRY_RUN) return dryRunResponse("instagram_post", args);
        if (!FB_PAGE_TOKEN || !IG_ACCOUNT_ID) throw new Error("INSTAGRAM_ACCOUNT_ID or FACEBOOK_PAGE_TOKEN not set");

        // Step 1: Create media container
        const container = await fetchJson(
          `${GRAPH_BASE}/${IG_ACCOUNT_ID}/media?image_url=${encodeURIComponent(args.image_url)}&caption=${encodeURIComponent(args.caption)}&access_token=${FB_PAGE_TOKEN}`,
          { method: "POST" }
        );

        // Step 2: Publish container
        const publish = await fetchJson(
          `${GRAPH_BASE}/${IG_ACCOUNT_ID}/media_publish?creation_id=${container.id}&access_token=${FB_PAGE_TOKEN}`,
          { method: "POST" }
        );

        return { content: [{ type: "text", text: `Instagram post published. Media ID: ${publish.id}` }] };
      }

      // ── Instagram Summary ────────────────────────────────────────────────
      case "instagram_get_summary": {
        if (!FB_PAGE_TOKEN || !IG_ACCOUNT_ID) throw new Error("Instagram credentials not set");
        const limit = args.limit || 5;
        const data = await fetchJson(
          `${GRAPH_BASE}/${IG_ACCOUNT_ID}/media?fields=caption,media_type,timestamp,like_count,comments_count&limit=${limit}&access_token=${FB_PAGE_TOKEN}`
        );
        const posts = (data.data || []).map(p => ({
          caption: (p.caption || "").substring(0, 100),
          type: p.media_type,
          timestamp: p.timestamp,
          likes: p.like_count || 0,
          comments: p.comments_count || 0,
        }));
        return { content: [{ type: "text", text: JSON.stringify(posts, null, 2) }] };
      }

      // ── Twitter Post ─────────────────────────────────────────────────────
      case "twitter_post": {
        if (DRY_RUN) return dryRunResponse("twitter_post", args);
        if (!TWITTER_API_KEY || !TWITTER_ACCESS_TOKEN) throw new Error("Twitter credentials not set in .env");

        const url = "https://api.twitter.com/2/tweets";
        const body = { text: args.text };
        if (args.reply_to_id) body.reply = { in_reply_to_tweet_id: args.reply_to_id };

        const bodyStr = JSON.stringify(body);
        const authHeader = await twitterOAuth1Header("POST", url, {});

        const fetch = (await import("node-fetch")).default;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: authHeader,
            "Content-Type": "application/json",
          },
          body: bodyStr,
        });
        const json = await res.json();
        if (json.errors) throw new Error(json.errors[0].message);
        return { content: [{ type: "text", text: `Tweet posted. ID: ${json.data?.id}` }] };
      }

      // ── Twitter Summary ──────────────────────────────────────────────────
      case "twitter_get_summary": {
        if (!TWITTER_BEARER) throw new Error("TWITTER_BEARER_TOKEN not set in .env");
        const max = args.max_results || 10;

        // Get authenticated user's ID first
        const fetch = (await import("node-fetch")).default;
        const meRes = await fetch("https://api.twitter.com/2/users/me", {
          headers: { Authorization: `Bearer ${TWITTER_BEARER}` },
        });
        const me = await meRes.json();
        if (me.errors) throw new Error(me.errors[0].message);

        const userId = me.data.id;
        const tweetsRes = await fetch(
          `https://api.twitter.com/2/users/${userId}/tweets?max_results=${max}&tweet.fields=public_metrics,created_at`,
          { headers: { Authorization: `Bearer ${TWITTER_BEARER}` } }
        );
        const tweets = await tweetsRes.json();
        const formatted = (tweets.data || []).map(t => ({
          text: t.text.substring(0, 100),
          created_at: t.created_at,
          likes: t.public_metrics?.like_count || 0,
          retweets: t.public_metrics?.retweet_count || 0,
          replies: t.public_metrics?.reply_count || 0,
        }));
        return { content: [{ type: "text", text: JSON.stringify(formatted, null, 2) }] };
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
console.error("Social MCP server running");
