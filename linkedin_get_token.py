"""
One-time script to generate your LinkedIn OAuth access token.

Steps:
    1. Go to https://www.linkedin.com/developers/ → Create App
    2. Add products: "Share on LinkedIn" + "Sign In with LinkedIn using OpenID Connect"
    3. Copy Client ID and Client Secret into .env as LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET
    4. In the app's Auth tab, add redirect URL: http://localhost:3000
    5. Run: python linkedin_get_token.py
    6. Browser opens → Sign in → Authorize
    7. Copy the printed values into .env
"""

import os
import http.server
import threading
import webbrowser
import urllib.parse
import requests
from pathlib import Path
from dotenv import load_dotenv

VAULT_ROOT = Path(__file__).resolve().parent
load_dotenv(VAULT_ROOT / ".env")

CLIENT_ID     = os.environ.get("LINKEDIN_CLIENT_ID", "")
CLIENT_SECRET = os.environ.get("LINKEDIN_CLIENT_SECRET", "")
REDIRECT_URI  = "http://localhost:3000"
PORT          = 3000
SCOPES        = ["openid", "profile", "w_member_social"]

auth_code_holder = {}


class CallbackHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        params = urllib.parse.parse_qs(parsed.query)
        if "code" in params:
            auth_code_holder["code"] = params["code"][0]
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"<h2>Authorization successful! Return to your terminal.</h2>")
        else:
            error = params.get("error_description", ["Unknown error"])[0]
            auth_code_holder["error"] = error
            self.send_response(400)
            self.end_headers()
            self.wfile.write(b"<h2>Authorization failed. Check terminal.</h2>")

    def log_message(self, *args):
        pass


def main():
    if not CLIENT_ID or not CLIENT_SECRET:
        print("ERROR: Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in .env first.")
        return

    params = urllib.parse.urlencode({
        "response_type": "code",
        "client_id":     CLIENT_ID,
        "redirect_uri":  REDIRECT_URI,
        "scope":         " ".join(SCOPES),
        "state":         "ai_fte_vault",
    })
    auth_url = f"https://www.linkedin.com/oauth/v2/authorization?{params}"

    server = http.server.HTTPServer(("localhost", PORT), CallbackHandler)
    thread = threading.Thread(target=server.handle_request)
    thread.start()

    print(f"\nOpening browser for LinkedIn authorization...")
    print(f"If it doesn't open, visit:\n{auth_url}\n")
    webbrowser.open(auth_url)
    thread.join(timeout=120)

    if "error" in auth_code_holder:
        print(f"Authorization failed: {auth_code_holder['error']}")
        return
    if "code" not in auth_code_holder:
        print("Timed out waiting for authorization.")
        return

    # Exchange code for access token
    resp = requests.post(
        "https://www.linkedin.com/oauth/v2/accessToken",
        data={
            "grant_type":    "authorization_code",
            "code":          auth_code_holder["code"],
            "redirect_uri":  REDIRECT_URI,
            "client_id":     CLIENT_ID,
            "client_secret": CLIENT_SECRET,
        },
    )
    resp.raise_for_status()
    data = resp.json()
    access_token = data.get("access_token")
    expires_in   = data.get("expires_in", 0)

    # Get person URN
    me = requests.get(
        "https://api.linkedin.com/v2/userinfo",
        headers={"Authorization": f"Bearer {access_token}"},
    ).json()
    person_id = me.get("sub", "")

    print("\nSuccess! Add these lines to your .env file:\n")
    print(f"LINKEDIN_ACCESS_TOKEN={access_token}")
    print(f"LINKEDIN_PERSON_ID={person_id}")
    print(f"\nToken is valid for {expires_in // 86400} days.")


if __name__ == "__main__":
    main()
