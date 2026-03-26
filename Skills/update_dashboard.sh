#!/bin/bash
# Skill: update_dashboard
# Reads filenames from /Needs_Action and updates Dashboard.md Pending Tasks section.

VAULT="/c/Users/Solution tech/Documents/IT Course/Quarter4/Hekathons/hekathon0/AI_Employee_Vault"
NEEDS_ACTION="$VAULT/Needs_Action"
DASHBOARD="$VAULT/Dashboard.md"
TIMESTAMP=$(date '+%Y-%m-%d %H:%M')

# Collect .md files from Needs_Action
files=()
while IFS= read -r -d '' f; do
  files+=("$(basename "$f" .md)")
done < <(find "$NEEDS_ACTION" -maxdepth 1 -name "*.md" -print0 2>/dev/null | sort -z)

# Build the new Pending Tasks content
if [ ${#files[@]} -eq 0 ]; then
  TASK_LIST="_No pending tasks. The \`/Needs_Action\` folder is empty._"
else
  TASK_LIST=""
  for name in "${files[@]}"; do
    TASK_LIST+="- [ ] [[${name}]]"$'\n'
  done
  TASK_LIST="${TASK_LIST%$'\n'}"  # trim trailing newline
fi

# Read the current dashboard
CONTENT=$(cat "$DASHBOARD")

# Replace the Pending Tasks section (between the header and the next ---)
NEW_CONTENT=$(echo "$CONTENT" | awk -v tasks="$TASK_LIST" -v ts="$TIMESTAMP" '
  BEGIN { in_section=0; printed=0 }
  /^## Pending Tasks/ {
    print $0
    print ""
    print tasks
    print ""
    in_section=1
    printed=1
    next
  }
  /^---$/ && in_section {
    in_section=0
    print $0
    next
  }
  /^> Last updated:/ {
    print "> Last updated: " ts
    next
  }
  !in_section { print }
')

echo "$NEW_CONTENT" > "$DASHBOARD"

echo "Dashboard updated at $TIMESTAMP — ${#files[@]} pending task(s)."
