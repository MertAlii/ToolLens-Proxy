; ToolLens NSIS Installer Hooks — Non-truncating User PATH registration for `toollens` CLI
; Uses PowerShell .NET Environment API instead of NSIS ReadRegStr (which truncates >1024-char PATH)

!macro NSIS_HOOK_POSTINSTALL
  nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$bin = Join-Path \"$INSTDIR\" \"bin\"; $$cur = [Environment]::GetEnvironmentVariable(\"Path\", \"User\"); $$parts = @(); if ($$cur) { $$parts = $$cur -split \";\" | Where-Object { $$_.Trim() -ne \"\" } }; $$norm = $$bin.TrimEnd(\"\\\").ToLowerInvariant(); $$exists = $$parts | Where-Object { $$_.Trim().TrimEnd(\"\\\").ToLowerInvariant() -eq $$norm }; if (-not $$exists) { $$updated = ($$parts + $$bin) -join \";\"; [Environment]::SetEnvironmentVariable(\"Path\", $$updated, \"User\") }"'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$bin = (Join-Path \"$INSTDIR\" \"bin\").TrimEnd(\"\\\").ToLowerInvariant(); $$root = \"$INSTDIR\".TrimEnd(\"\\\").ToLowerInvariant(); $$cur = [Environment]::GetEnvironmentVariable(\"Path\", \"User\"); if ($$cur) { $$parts = $$cur -split \";\" | Where-Object { $$t = $$_.Trim().TrimEnd(\"\\\").ToLowerInvariant(); $$t -ne \"\" -and $$t -ne $$bin -and $$t -ne $$root }; [Environment]::SetEnvironmentVariable(\"Path\", ($$parts -join \";\"), \"User\") }"'
!macroend
