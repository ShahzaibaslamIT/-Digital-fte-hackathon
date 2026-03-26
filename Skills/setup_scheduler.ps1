# AI Employee Vault — Task Scheduler Setup
# Run once to register all scheduled tasks with Windows Task Scheduler
# Usage: powershell -ExecutionPolicy Bypass -File setup_scheduler.ps1

$VaultPath  = "C:\Users\Solution tech\Documents\IT Course\Quarter4\Hekathons\hekathon0\AI_Employee_Vault"
$SkillsPath = "$VaultPath\Skills"
$LogFile    = "$VaultPath\Logs\scheduler.log"
$Timestamp  = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

if (!(Test-Path "$VaultPath\Logs")) { New-Item -ItemType Directory -Path "$VaultPath\Logs" | Out-Null }

Write-Host "AI Employee Vault - Registering Scheduled Tasks" -ForegroundColor Cyan
Write-Host "================================================="
Add-Content $LogFile "$Timestamp | SETUP | task-scheduler | Registering all tasks"

# ── Helper ────────────────────────────────────────────────────────────────────

function Register-VaultTask {
    param(
        [string]$TaskName,
        [string]$ScriptFile,
        [object]$Trigger,
        [string]$Description
    )
    $FullName = "AIEmployee_$TaskName"
    $Action = New-ScheduledTaskAction `
        -Execute "powershell.exe" `
        -Argument "-ExecutionPolicy Bypass -WindowStyle Hidden -File `"$SkillsPath\$ScriptFile`""

    # Remove existing task if present
    Unregister-ScheduledTask -TaskName $FullName -Confirm:$false -ErrorAction SilentlyContinue

    Register-ScheduledTask `
        -TaskName $FullName `
        -Action $Action `
        -Trigger $Trigger `
        -Description $Description `
        -ErrorAction Stop | Out-Null

    Write-Host "  [OK] $FullName" -ForegroundColor Green
    Add-Content $LogFile "$Timestamp | REGISTERED | $FullName | $Description"
}

# ── 1. gmail-watcher — every 15 minutes ──────────────────────────────────────

try {
    $GmailTrigger = New-ScheduledTaskTrigger -RepetitionInterval (New-TimeSpan -Minutes 15) -Once -At (Get-Date)
    Register-VaultTask `
        -TaskName "gmail_watcher" `
        -ScriptFile "run_gmail_watcher.ps1" `
        -Trigger $GmailTrigger `
        -Description "Poll Gmail every 15 min, create tasks in /Needs_Action"
} catch {
    Write-Host "  [FAIL] gmail_watcher: $_" -ForegroundColor Red
    Add-Content $LogFile "$Timestamp | FAILED | AIEmployee_gmail_watcher | $_"
}

# ── 2. dashboard-manager — daily at 08:00 ────────────────────────────────────

try {
    $DashTrigger = New-ScheduledTaskTrigger -Daily -At "08:00"
    Register-VaultTask `
        -TaskName "dashboard_manager" `
        -ScriptFile "run_dashboard_manager.ps1" `
        -Trigger $DashTrigger `
        -Description "Rebuild Dashboard.md daily at 08:00"
} catch {
    Write-Host "  [FAIL] dashboard_manager: $_" -ForegroundColor Red
    Add-Content $LogFile "$Timestamp | FAILED | AIEmployee_dashboard_manager | $_"
}

# ── 3. linkedin-post — Mon/Wed/Fri at 09:00 ──────────────────────────────────

try {
    $LinkedInTrigger = New-ScheduledTaskTrigger -Weekly `
        -DaysOfWeek Monday,Wednesday,Friday -At "09:00"
    Register-VaultTask `
        -TaskName "linkedin_post" `
        -ScriptFile "run_linkedin_post.ps1" `
        -Trigger $LinkedInTrigger `
        -Description "Draft LinkedIn post Mon/Wed/Fri at 09:00"
} catch {
    Write-Host "  [FAIL] linkedin_post: $_" -ForegroundColor Red
    Add-Content $LogFile "$Timestamp | FAILED | AIEmployee_linkedin_post | $_"
}

# ── 4. create-plan — weekly Monday at 07:30 ──────────────────────────────────

try {
    $PlanTrigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At "07:30"
    Register-VaultTask `
        -TaskName "create_plan" `
        -ScriptFile "run_create_plan.ps1" `
        -Trigger $PlanTrigger `
        -Description "Weekly planning loop over /Needs_Action every Monday at 07:30"
} catch {
    Write-Host "  [FAIL] create_plan: $_" -ForegroundColor Red
    Add-Content $LogFile "$Timestamp | FAILED | AIEmployee_create_plan | $_"
}

# ── 5. hitl-watcher — on user logon ──────────────────────────────────────────

try {
    $HitlAction = New-ScheduledTaskAction -Execute "powershell.exe" `
        -Argument "-ExecutionPolicy Bypass -WindowStyle Hidden -File `"$SkillsPath\run_hitl_watcher.ps1`""
    $HitlTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $HitlPrincipal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive
    Unregister-ScheduledTask -TaskName "AIEmployee_hitl_watcher" -Confirm:$false -ErrorAction SilentlyContinue
    Register-ScheduledTask -TaskName "AIEmployee_hitl_watcher" `
        -Action $HitlAction -Trigger $HitlTrigger -Principal $HitlPrincipal `
        -Description "Start HITL approval watcher on logon (runs continuously)" `
        -ErrorAction Stop | Out-Null
    Write-Host "  [OK] AIEmployee_hitl_watcher" -ForegroundColor Green
    Add-Content $LogFile "$Timestamp | REGISTERED | AIEmployee_hitl_watcher | On logon"
} catch {
    Write-Host "  [FAIL] hitl_watcher: $_" -ForegroundColor Red
    Add-Content $LogFile "$Timestamp | FAILED | AIEmployee_hitl_watcher | $_"
}

# ── 6. drop-zone watcher — on user logon ─────────────────────────────────────

try {
    $DropAction = New-ScheduledTaskAction -Execute "powershell.exe" `
        -Argument "-ExecutionPolicy Bypass -WindowStyle Hidden -File `"$SkillsPath\run_drop_watcher.ps1`""
    $DropTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $DropPrincipal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive
    Unregister-ScheduledTask -TaskName "AIEmployee_drop_watcher" -Confirm:$false -ErrorAction SilentlyContinue
    Register-ScheduledTask -TaskName "AIEmployee_drop_watcher" `
        -Action $DropAction -Trigger $DropTrigger -Principal $DropPrincipal `
        -Description "Start AI_Drop_Zone file watcher on logon (runs continuously)" `
        -ErrorAction Stop | Out-Null
    Write-Host "  [OK] AIEmployee_drop_watcher" -ForegroundColor Green
    Add-Content $LogFile "$Timestamp | REGISTERED | AIEmployee_drop_watcher | On logon"
} catch {
    Write-Host "  [FAIL] drop_watcher: $_" -ForegroundColor Red
    Add-Content $LogFile "$Timestamp | FAILED | AIEmployee_drop_watcher | $_"
}

# ── Summary ───────────────────────────────────────────────────────────────────

Write-Host ""
Write-Host "Done. Verify in Task Scheduler > Task Scheduler Library" -ForegroundColor Cyan
Write-Host "All tasks prefixed with 'AIEmployee_'"
Write-Host ""
Write-Host "Active schedules:"
Write-Host "  AIEmployee_gmail_watcher     Every 15 minutes"
Write-Host "  AIEmployee_dashboard_manager Daily at 08:00"
Write-Host "  AIEmployee_linkedin_post     Mon/Wed/Fri at 09:00"
Write-Host "  AIEmployee_create_plan       Weekly Monday at 07:30"
Write-Host "  AIEmployee_hitl_watcher      On logon (continuous)"
Write-Host "  AIEmployee_drop_watcher      On logon (continuous)"

Add-Content $LogFile "$Timestamp | SETUP_COMPLETE | task-scheduler | 6 tasks registered"
