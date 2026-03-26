"""
Ralph Wiggum Stop Hook
======================
Configured as a Claude Code Stop hook in .claude/settings.json.
Intercepts Claude's exit and re-injects the task prompt if an active
Ralph Wiggum task is still in progress.

Exit codes:
  0 = allow exit (no active task, or task complete)
  1 = block exit (re-inject prompt to continue)

Hook input (stdin): JSON with Claude's last output
Hook output (stdout): JSON with {"decision": "block", "reason": "...", "prompt": "..."}
                   or {"decision": "allow"}
"""

import sys
import json
import os
from pathlib import Path
from datetime import datetime

VAULT_ROOT = Path(__file__).parent
PLANS_DIR  = VAULT_ROOT / "Plans"
DONE_DIR   = VAULT_ROOT / "Done"
LOGS_DIR   = VAULT_ROOT / "Logs"
MAX_DEFAULT_ITERATIONS = 10

def log(msg):
    LOGS_DIR.mkdir(exist_ok=True)
    ts = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    with open(LOGS_DIR / "ralph_wiggum.log", "a", encoding="utf-8") as f:
        f.write(f"{ts} | {msg}\n")

def find_active_ralph_tasks():
    """Find all ralph_*.md files in /Plans with status: in_progress"""
    tasks = []
    for f in PLANS_DIR.glob("ralph_*.md"):
        content = f.read_text(encoding="utf-8")
        if "status: in_progress" in content:
            tasks.append(f)
    return tasks

def parse_frontmatter(content):
    """Simple YAML frontmatter parser"""
    meta = {}
    if not content.startswith("---"):
        return meta
    end = content.find("---", 3)
    if end == -1:
        return meta
    fm = content[3:end].strip()
    for line in fm.splitlines():
        if ":" in line:
            key, _, val = line.partition(":")
            meta[key.strip()] = val.strip()
    return meta

def update_iteration(filepath, meta, new_iteration, new_status=None):
    """Update current_iteration and optionally status in the state file"""
    content = filepath.read_text(encoding="utf-8")
    content = content.replace(
        f"current_iteration: {meta.get('current_iteration', 0)}",
        f"current_iteration: {new_iteration}"
    )
    if new_status:
        content = content.replace("status: in_progress", f"status: {new_status}")
    filepath.write_text(content, encoding="utf-8")

def extract_task_prompt(content):
    """Extract the ## Task Prompt section"""
    if "## Task Prompt" not in content:
        return None
    start = content.find("## Task Prompt") + len("## Task Prompt")
    end = content.find("##", start)
    prompt = content[start:end if end != -1 else None].strip()
    return prompt if prompt else None

def is_completion_file_present(meta):
    """Check if the expected completion file exists in /Done/"""
    completion_file = meta.get("completion_file", "")
    if not completion_file:
        return False
    dest = VAULT_ROOT / completion_file.lstrip("/")
    return dest.exists()

def check_completion_promise(last_output, meta):
    """Check if Claude's last output contains the completion promise"""
    promise = meta.get("completion_promise", "TASK_COMPLETE")
    return promise in (last_output or "")

def main():
    # Read Claude's stop hook input
    try:
        hook_input = json.loads(sys.stdin.read())
        last_output = hook_input.get("transcript", [{}])[-1].get("content", "")
        if isinstance(last_output, list):
            last_output = " ".join(
                block.get("text", "") for block in last_output
                if isinstance(block, dict)
            )
    except Exception:
        last_output = ""

    active_tasks = find_active_ralph_tasks()

    if not active_tasks:
        # No active Ralph tasks — allow exit normally
        print(json.dumps({"decision": "allow"}))
        sys.exit(0)

    task_file = active_tasks[0]  # Process one at a time
    content = task_file.read_text(encoding="utf-8")
    meta = parse_frontmatter(content)

    max_iter = int(meta.get("max_iterations", MAX_DEFAULT_ITERATIONS))
    current_iter = int(meta.get("current_iteration", 0))
    new_iter = current_iter + 1

    log(f"Ralph check | task={task_file.name} | iteration={new_iter}/{max_iter}")

    # Check max iterations
    if new_iter >= max_iter:
        update_iteration(task_file, meta, new_iter, new_status="max_iterations")
        log(f"Max iterations reached for {task_file.name} — allowing exit")
        print(json.dumps({"decision": "allow"}))
        sys.exit(0)

    # Check completion conditions
    if is_completion_file_present(meta) or check_completion_promise(last_output, meta):
        update_iteration(task_file, meta, new_iter, new_status="complete")
        log(f"Task complete: {task_file.name}")
        print(json.dumps({"decision": "allow"}))
        sys.exit(0)

    # Task not complete — increment and re-inject
    update_iteration(task_file, meta, new_iter)
    prompt = extract_task_prompt(content)

    if not prompt:
        log(f"No task prompt found in {task_file.name} — allowing exit")
        print(json.dumps({"decision": "allow"}))
        sys.exit(0)

    re_inject = (
        f"[Ralph Wiggum — Iteration {new_iter}/{max_iter}]\n"
        f"Task not yet complete. Continue working:\n\n{prompt}\n\n"
        f"When done, output: TASK_COMPLETE"
    )

    log(f"Blocking exit — re-injecting prompt (iteration {new_iter})")
    print(json.dumps({
        "decision": "block",
        "reason": f"Task '{task_file.stem}' still in progress (iteration {new_iter}/{max_iter})",
        "prompt": re_inject,
    }))
    sys.exit(1)


if __name__ == "__main__":
    main()
