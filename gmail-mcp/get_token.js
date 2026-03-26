/**
 * One-time script to generate your Gmail OAuth refresh token.
 *
 * Steps:
 *   1. Make sure .env has GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET filled in
 *   2. Run: node get_token.js
 *   3. A browser window will open — sign in and authorize
 *   4. The script prints your GMAIL_REFRESH_TOKEN automatically
 *   5. Paste that token into .env as GMAIL_REFRESH_TOKEN
 */

import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { google } from "googleapis";
import http from "http";
import { URL } from "url";

// Load .env from vault root (one folder above gmail-mcp/)
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, "../.env") });

const PORT = 3000;
const REDIRECT_URI = `http://localhost:${PORT}`;

const oauth2 = new google.auth.OAuth2(
  process.env.GMAIL_CLIENT_ID,
  process.env.GMAIL_CLIENT_SECRET,
  REDIRECT_URI
);

const SCOPES = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.readonly",
];

const authUrl = oauth2.generateAuthUrl({
  access_type: "offline",
  scope: SCOPES,
  prompt: "consent",
});

console.log("\nOpening browser for Google authorization...");
console.log("If it does not open automatically, visit:\n");
console.log(authUrl, "\n");

// Try to open the browser automatically
const { exec } = await import("child_process");
exec(`start "" "${authUrl}"`);

// Start local server to capture the redirect
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, REDIRECT_URI);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");

  if (error) {
    res.end(`<h2>Authorization failed: ${error}</h2><p>You can close this tab.</p>`);
    console.error("\nAuthorization failed:", error);
    server.close();
    return;
  }

  if (!code) {
    res.end("<h2>Waiting for authorization...</h2>");
    return;
  }

  res.end(`
    <h2>Authorization successful!</h2>
    <p>You can close this tab and return to your terminal.</p>
  `);

  try {
    const { tokens } = await oauth2.getToken(code);
    console.log("\nSuccess! Add this line to your .env file:\n");
    console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`);
    console.log("\nYour access token expires at:", new Date(tokens.expiry_date).toISOString());
  } catch (err) {
    console.error("\nFailed to exchange code for tokens:", err.message);
  }

  server.close();
});

server.listen(PORT, () => {
  console.log(`Listening on ${REDIRECT_URI} for Google's redirect...`);
});
