"""
LinkedIn Poster — AI Employee Vault (Silver Tier)

Watches /Approved/ for linkedin_draft_*.md files with:
    status: ready_to_post   (Draft-Only mode — notifies human)
    decision: APPROVED      (Auto-Publish mode — posts via LinkedIn API)

Usage:
    python linkedin_poster.py        # run once (process all pending approvals)
    python linkedin_poster.py --watch  # keep watching /Approved/ continuously

Logging: /Logs/linkedin_posts.md
"""

import os
import sys
import time
import re
import requests

# Force UTF-8 output on Windows
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")
from datetime import datetime, timezone
from pathlib import Path
from dotenv import load_dotenv

# ── Config ────────────────────────────────────────────────────────────────────

VAULT_ROOT   = Path(__file__).resolve().parent
APPROVED_DIR = VAULT_ROOT / "Approved"
DONE_DIR     = VAULT_ROOT / "Done"
LOGS_DIR     = VAULT_ROOT / "Logs"
LOG_FILE     = LOGS_DIR / "linkedin_posts.md"

load_dotenv(VAULT_ROOT / ".env")

ACCESS_TOKEN = os.environ.get("LINKEDIN_ACCESS_TOKEN", "")
PERSON_ID    = os.environ.get("LINKEDIN_PERSON_ID", "")
DRY_RUN      = os.environ.get("DRY_RUN", "true").lower() == "true"

WATCH_INTERVAL = 30  # seconds between scans when in --watch mode

# ── LinkedIn API ──────────────────────────────────────────────────────────────

def post_to_linkedin(text: str) -> dict:
    """Publish a text post to LinkedIn."""
    url = "https://api.linkedin.com/v2/ugcPosts"
    headers = {
        "Authorization": f"Bearer {ACCESS_TOKEN}",
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
    }
    payload = {
        "author": f"urn:li:person:{PERSON_ID}",
        "lifecycleState": "PUBLISHED",
        "specificContent": {
            "com.linkedin.ugc.ShareContent": {
                "shareCommentary": {"text": text},
                "shareMediaCategory": "NONE",
            }
        },
        "visibility": {
            "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
        },
    }
    resp = requests.post(url, headers=headers, json=payload)
    resp.raise_for_status()
    return resp.headers  # LinkedIn returns post ID in x-restli-id header

# ── File parsing ──────────────────────────────────────────────────────────────

def parse_frontmatter(text: str) -> dict:
    """Extract YAML frontmatter fields as a dict."""
    meta = {}
    if not text.startswith("---"):
        return meta
    end = text.find("---", 3)
    if end == -1:
        return meta
    for line in text[3:end].splitlines():
        if ":" in line:
            k, _, v = line.partition(":")
            meta[k.strip()] = v.strip()
    return meta


def extract_post_content(text: str) -> str:
    """Pull out the post body from ## Post Content section."""
    match = re.search(r"## Post Content\s*\n+(.*?)(\n---|\Z)", text, re.DOTALL)
    if match:
        return match.group(1).strip()
    return ""

# ── Logging ───────────────────────────────────────────────────────────────────

def write_log(status: str, post_type: str, preview: str):
    LOGS_DIR.mkdir(exist_ok=True)
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if not LOG_FILE.exists():
        LOG_FILE.write_text(
            "# LinkedIn Posts Log\n\n"
            "| Timestamp | Status | Type | Preview |\n"
            "|-----------|--------|------|---------|\n",
            encoding="utf-8",
        )
    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(f"| {now} | {status} | {post_type} | {preview[:80]} |\n")

# ── Core processor ────────────────────────────────────────────────────────────

def process_file(filepath: Path):
    text = filepath.read_text(encoding="utf-8")
    meta = parse_frontmatter(text)

    action_type = meta.get("action_type", "")
    if "linkedin" not in action_type.lower():
        return  # not a LinkedIn file

    status   = meta.get("status", "")
    decision = meta.get("decision", "")
    mode     = meta.get("mode", "auto_publish")
    post_type = meta.get("post_type", "unknown")
    content  = extract_post_content(text)

    if not content:
        print(f"[!] No post content found in {filepath.name} — skipping.")
        return

    preview = content[:60].replace("\n", " ")

    # ── Auto-Publish mode (check BEFORE draft-only so decision takes priority) ─
    if decision.upper() == "APPROVED":
        if DRY_RUN:
            print(f"[DRY RUN] Would publish to LinkedIn:")
            print(f"          Person ID : {PERSON_ID or 'test-person-id'}")
            print(f"          Preview   : {preview}...")
            print(f"          Full post :\n")
            print("-" * 60)
            print(content)
            print("-" * 60)
            write_log("DRY_RUN", post_type, preview)
            dest = DONE_DIR / filepath.name
            filepath.rename(dest)
            print(f"\n          Archived to /Done/{filepath.name}\n")
            return

        if not ACCESS_TOKEN or not PERSON_ID:
            print(f"[!] LINKEDIN_ACCESS_TOKEN or LINKEDIN_PERSON_ID missing in .env")
            print(f"    Run: python linkedin_get_token.py")
            return

        print(f"[POST] Publishing: {preview}...")
        try:
            headers = post_to_linkedin(content)
            post_id = headers.get("x-restli-id", "unknown")
            print(f"       Published! Post ID: {post_id}")
            write_log("PUBLISHED", post_type, preview)
            dest = DONE_DIR / filepath.name
            filepath.rename(dest)
            print(f"       Archived to /Done/{filepath.name}\n")
        except requests.HTTPError as e:
            print(f"[!] LinkedIn API error: {e}")
            write_log("ERROR", post_type, str(e)[:80])
        return

    if decision.upper() == "REJECTED":
        print(f"[REJECTED] {filepath.name} — moving to /Done/")
        write_log("REJECTED", post_type, preview)
        dest = DONE_DIR / filepath.name
        filepath.rename(dest)
        return

    # ── Draft-Only mode ───────────────────────────────────────────────────────
    if mode == "draft_only" or status == "ready_to_post":
        print(f"[DRAFT] {filepath.name}")
        print(f"        Mode: Draft-Only — copy and paste to LinkedIn manually.")
        print(f"        Preview: {preview}...")
        write_log("DRAFT_SAVED", post_type, preview)
        dest = DONE_DIR / filepath.name
        filepath.rename(dest)
        print(f"        Archived to /Done/{filepath.name}\n")
        return

    print(f"[SKIP] {filepath.name} — no decision yet (status: {status})")


def scan_approved():
    files = list(APPROVED_DIR.glob("linkedin_draft_*.md"))
    if not files:
        print(f"[{datetime.now().strftime('%H:%M:%S')}] No LinkedIn drafts in /Approved/.")
        return
    for f in files:
        process_file(f)

# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    watch_mode = "--watch" in sys.argv

    print("LinkedIn Poster — AI Employee Vault")
    print(f"Scanning: {APPROVED_DIR}")
    print(f"Mode: {'Watch (every 30s)' if watch_mode else 'Single scan'}\n")

    if watch_mode:
        try:
            while True:
                scan_approved()
                time.sleep(WATCH_INTERVAL)
        except KeyboardInterrupt:
            print("\nStopped.")
    else:
        scan_approved()


if __name__ == "__main__":
    main()
