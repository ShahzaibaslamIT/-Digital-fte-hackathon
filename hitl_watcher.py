"""
HITL Watcher — AI Employee Vault (Silver Tier)

Monitors three folders continuously:
  /Pending_Approval/ — checks for expired approvals
  /Approved/         — executes approved actions
  /Rejected/         — logs rejections and updates source tasks

Supported action_type values (read from file frontmatter):
  email         — sends via Gmail API
  linkedin_post — hands off to linkedin_poster.py
  generic       — logs and notifies, no automated action

Usage:
    python hitl_watcher.py
    Stop with Ctrl+C.
"""

import os
import sys
import time
import base64
import re
from datetime import datetime, timezone, timedelta
from pathlib import Path
from dotenv import load_dotenv
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

# ── Config ────────────────────────────────────────────────────────────────────

VAULT_ROOT        = Path(__file__).resolve().parent
PENDING_DIR       = VAULT_ROOT / "Pending_Approval"
APPROVED_DIR      = VAULT_ROOT / "Approved"
REJECTED_DIR      = VAULT_ROOT / "Rejected"
NEEDS_ACTION_DIR  = VAULT_ROOT / "Needs_Action"
DONE_DIR          = VAULT_ROOT / "Done"
LOGS_DIR          = VAULT_ROOT / "Logs"
APPROVALS_LOG     = LOGS_DIR / "approvals.md"

EXPIRY_CHECK_INTERVAL = 300  # check for expired approvals every 5 minutes

load_dotenv(VAULT_ROOT / ".env")

# ── Logging ───────────────────────────────────────────────────────────────────

def write_log(status: str, filename: str, detail: str):
    LOGS_DIR.mkdir(exist_ok=True)
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if not APPROVALS_LOG.exists():
        APPROVALS_LOG.write_text(
            "# Approvals Log\n\n"
            "| Timestamp | Decision | File | Detail |\n"
            "|-----------|----------|------|--------|\n",
            encoding="utf-8",
        )
    with APPROVALS_LOG.open("a", encoding="utf-8") as f:
        f.write(f"| {now} | {status} | {filename} | {detail} |\n")

# ── Frontmatter parser ────────────────────────────────────────────────────────

def parse_frontmatter(text: str) -> dict:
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


def extract_section(text: str, heading: str) -> str:
    pattern = rf"## {re.escape(heading)}\s*\n+(.*?)(\n## |\Z)"
    match = re.search(pattern, text, re.DOTALL)
    return match.group(1).strip() if match else ""

# ── Gmail send ────────────────────────────────────────────────────────────────

def send_email_action(filepath: Path, meta: dict, body: str):
    """Execute an approved email send via Gmail API."""
    try:
        from google.oauth2.credentials import Credentials
        from google.auth.transport.requests import Request
        from googleapiclient.discovery import build

        creds = Credentials(
            token=None,
            refresh_token=os.environ["GMAIL_REFRESH_TOKEN"],
            client_id=os.environ["GMAIL_CLIENT_ID"],
            client_secret=os.environ["GMAIL_CLIENT_SECRET"],
            token_uri="https://oauth2.googleapis.com/token",
            scopes=["https://www.googleapis.com/auth/gmail.send"],
        )
        creds.refresh(Request())
        service = build("gmail", "v1", credentials=creds, cache_discovery=False)

        # Extract to/subject/body from the approval file
        to      = meta.get("to", "")
        subject = meta.get("subject", "No Subject")

        # Build raw email
        raw_msg = (
            f"To: {to}\r\n"
            f"Subject: {subject}\r\n"
            f"Content-Type: text/plain; charset=utf-8\r\n\r\n"
            f"{body}"
        )
        encoded = base64.urlsafe_b64encode(raw_msg.encode("utf-8")).decode("utf-8")
        service.users().messages().send(
            userId="me",
            body={"raw": encoded}
        ).execute()

        print(f"[EMAIL SENT] To: {to} | Subject: {subject}")
        write_log("APPROVED+EXECUTED", filepath.name, f"Email sent to {to}")
        return True

    except Exception as e:
        print(f"[!] Email send failed: {e}")
        write_log("APPROVED+FAILED", filepath.name, str(e)[:100])
        return False

# ── Action router ─────────────────────────────────────────────────────────────

def execute_approved(filepath: Path):
    """Read an approved file and execute its action."""
    text = filepath.read_text(encoding="utf-8")
    meta = parse_frontmatter(text)
    action_type = meta.get("action_type", "generic").lower()

    print(f"\n[APPROVED] {filepath.name}")
    print(f"           Action type: {action_type}")

    # ── Email ─────────────────────────────────────────────────────────────────
    if action_type == "email":
        email_body = extract_section(text, "Draft Email")
        if not email_body:
            email_body = extract_section(text, "Proposed Action")
        success = send_email_action(filepath, meta, email_body)
        if success:
            dest = DONE_DIR / filepath.name
            filepath.replace(dest)
            print(f"           Archived -> /Done/")

    # ── LinkedIn post ─────────────────────────────────────────────────────────
    elif "linkedin" in action_type:
        import subprocess
        result = subprocess.run(
            [sys.executable, str(VAULT_ROOT / "linkedin_poster.py")],
            capture_output=True, text=True
        )
        print(f"           linkedin_poster.py output: {result.stdout.strip()}")
        write_log("APPROVED+EXECUTED", filepath.name, "LinkedIn poster triggered")

    # ── Generic / unknown ─────────────────────────────────────────────────────
    else:
        proposed = extract_section(text, "Proposed Action")
        print(f"           Generic action — logging only.")
        print(f"           Action: {proposed[:100]}")
        write_log("APPROVED", filepath.name, f"Generic: {proposed[:80]}")
        dest = DONE_DIR / filepath.name
        filepath.replace(dest)
        print(f"           Archived -> /Done/")


def handle_rejected(filepath: Path):
    """Log a rejected approval."""
    text = filepath.read_text(encoding="utf-8")
    meta = parse_frontmatter(text)
    reason = extract_section(text, "Rejection Notes") or "No reason provided"
    action_type = meta.get("action_type", "unknown")

    print(f"\n[REJECTED] {filepath.name}")
    print(f"           Action type : {action_type}")
    print(f"           Reason      : {reason[:80]}")
    write_log("REJECTED", filepath.name, reason[:100])

    # Move to Done
    dest = DONE_DIR / filepath.name
    filepath.replace(dest)
    print(f"           Archived -> /Done/")


def check_expired():
    """Auto-reject any approval past its expiry datetime."""
    now = datetime.now(timezone.utc)
    for f in PENDING_DIR.glob("approval_*.md"):
        try:
            text = f.read_text(encoding="utf-8")
            meta = parse_frontmatter(text)
            expires_str = meta.get("expires", "")
            if not expires_str:
                continue
            expires = datetime.fromisoformat(expires_str.replace("Z", "+00:00"))
            if now > expires:
                print(f"\n[EXPIRED] {f.name}")
                write_log("EXPIRED", f.name, f"Expired at {expires_str}")
                # Create a Needs_Action task to notify human
                slug = f.stem.replace("approval_", "")
                expired_task = NEEDS_ACTION_DIR / f"expired_approval_{slug}.md"
                expired_task.write_text(
                    f"---\nstatus: needs_action\nsource: hitl-watcher\npriority: high\n---\n\n"
                    f"# Expired Approval: {f.name}\n\n"
                    f"An approval request expired without a decision.\n\n"
                    f"**Expired:** {expires_str}\n\n"
                    f"Review the original request and decide manually.\n",
                    encoding="utf-8"
                )
                dest = DONE_DIR / f.name
                f.replace(dest)
                print(f"           Archived -> /Done/, task created in /Needs_Action/")
        except Exception as e:
            print(f"[!] Error checking expiry for {f.name}: {e}")

# ── Watchdog handlers ─────────────────────────────────────────────────────────

class ApprovedHandler(FileSystemEventHandler):
    def on_created(self, event):
        if event.is_directory:
            return
        filepath = Path(event.src_path)
        if filepath.suffix != ".md":
            return
        time.sleep(0.5)
        if filepath.exists():
            execute_approved(filepath)


class RejectedHandler(FileSystemEventHandler):
    def on_created(self, event):
        if event.is_directory:
            return
        filepath = Path(event.src_path)
        if filepath.suffix != ".md":
            return
        time.sleep(0.5)
        if filepath.exists():
            handle_rejected(filepath)

# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    print("HITL Watcher -- AI Employee Vault")
    print(f"Watching: /Approved/  /Rejected/  /Pending_Approval/")
    print("Press Ctrl+C to stop.\n")

    # Process any files already sitting in /Approved/ or /Rejected/ on startup
    for f in APPROVED_DIR.glob("approval_*.md"):
        execute_approved(f)
    for f in REJECTED_DIR.glob("approval_*.md"):
        handle_rejected(f)

    observer = Observer()
    observer.schedule(ApprovedHandler(), str(APPROVED_DIR), recursive=False)
    observer.schedule(RejectedHandler(), str(REJECTED_DIR), recursive=False)
    observer.start()

    last_expiry_check = time.time()

    try:
        while True:
            time.sleep(1)
            if time.time() - last_expiry_check > EXPIRY_CHECK_INTERVAL:
                check_expired()
                last_expiry_check = time.time()
    except KeyboardInterrupt:
        print("\nStopping HITL Watcher.")
        write_log("SYSTEM", "hitl_watcher.py", "Watcher stopped by user")
        observer.stop()
    observer.join()


if __name__ == "__main__":
    main()
