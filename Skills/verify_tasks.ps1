Get-ScheduledTask | Where-Object { $_.TaskName -like 'AIEmployee_*' } | Select-Object TaskName, State | Format-Table -AutoSize
