"""
Perception Layer — File Watcher
Monitors ../AI_Drop_Zone/ for new files and creates tasks in /Needs_Action.
"""

import os
import time
from datetime import datetime, timezone
from pathlib import Path

from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

VAULT_ROOT = Path(__file__).resolve().parent
DROP_ZONE = VAULT_ROOT.parent / "AI_Drop_Zone"
NEEDS_ACTION = VAULT_ROOT / "Needs_Action"

TEXT_EXTENSIONS = {
    ".txt", ".md", ".csv", ".json", ".xml", ".html", ".htm",
    ".py", ".js", ".ts", ".yaml", ".yml", ".toml", ".ini",
    ".cfg", ".log", ".sql", ".sh", ".bat", ".ps1", ".env",
}


def read_file_content(filepath: Path) -> str:
    """Read file content; return summary for binary files."""
    if filepath.suffix.lower() in TEXT_EXTENSIONS:
        try:
            return filepath.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            pass
    # Binary or unreadable — summarize instead
    size = filepath.stat().st_size
    return f"[Binary file: {filepath.suffix or 'unknown type'}, {size:,} bytes]"


def create_task(filepath: Path) -> Path:
    """Create a .md task file in /Needs_Action from a dropped file."""
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    content = read_file_content(filepath)
    slug = filepath.stem.replace(" ", "_")
    task_name = f"drop_{slug}_{datetime.now().strftime('%H%M%S')}.md"
    task_path = NEEDS_ACTION / task_name

    frontmatter = (
        "---\n"
        "status: needs_action\n"
        "source: drop_zone\n"
        f"detected: {now}\n"
        f"original_file: {filepath.name}\n"
        "---\n"
    )

    body = (
        f"\n# Dropped File: {filepath.name}\n\n"
        f"**Detected:** {now}\n\n"
        "## Content\n\n"
        f"```\n{content}\n```\n"
    )

    task_path.write_text(frontmatter + body, encoding="utf-8")
    return task_path


class DropHandler(FileSystemEventHandler):
    def on_created(self, event):
        if event.is_directory:
            return
        filepath = Path(event.src_path)
        time.sleep(1)  # wait for file write to finish
        if not filepath.exists():
            return
        task = create_task(filepath)
        print(f"[+] {filepath.name} -> {task.name}")


def main():
    if not DROP_ZONE.exists():
        print(f"Creating drop zone: {DROP_ZONE}")
        DROP_ZONE.mkdir(parents=True, exist_ok=True)

    print(f"Watching: {DROP_ZONE}")
    print(f"Tasks go to: {NEEDS_ACTION}")
    print("Press Ctrl+C to stop.\n")

    observer = Observer()
    observer.schedule(DropHandler(), str(DROP_ZONE), recursive=False)
    observer.start()

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nStopping watcher.")
        observer.stop()
    observer.join()


if __name__ == "__main__":
    main()
