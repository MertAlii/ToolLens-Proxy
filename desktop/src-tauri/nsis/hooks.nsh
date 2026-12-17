; ToolLens NSIS Installer Hooks — User PATH registration for zero-Python `toollens` CLI
; Included by Tauri v2 NSIS bundler via bundle.windows.nsis.installerHooks

!macro NSIS_HOOK_POSTINSTALL
  ReadRegStr $0 HKCU "Environment" "Path"
  StrCmp $0 "" 0 +3
    WriteRegExpandStr HKCU "Environment" "Path" "$INSTDIR"
    Goto _toollens_path_done
  Push "$0"
  Push "$INSTDIR"
  Call _ToolLensStrContains
  Pop $1
  StrCmp $1 "1" _toollens_path_done
  WriteRegExpandStr HKCU "Environment" "Path" "$0;$INSTDIR"
  _toollens_path_done:
  SendMessage ${HWND_BROADCAST} ${WM_WININICHANGE} 0 "STR:Environment" /TIMEOUT=2000
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ReadRegStr $0 HKCU "Environment" "Path"
  StrCmp $0 "" _toollens_unpath_done
  Push "$0"
  Push ";$INSTDIR"
  Push ""
  Call un._ToolLensStrReplace
  Pop $0
  Push "$0"
  Push "$INSTDIR;"
  Push ""
  Call un._ToolLensStrReplace
  Pop $0
  Push "$0"
  Push "$INSTDIR"
  Push ""
  Call un._ToolLensStrReplace
  Pop $0
  WriteRegExpandStr HKCU "Environment" "Path" "$0"
  SendMessage ${HWND_BROADCAST} ${WM_WININICHANGE} 0 "STR:Environment" /TIMEOUT=2000
  _toollens_unpath_done:
!macroend

Function _ToolLensStrContains
  Exch $R1 ; needle
  Exch
  Exch $R0 ; haystack
  Push $R2
  Push $R3
  Push $R4
  StrLen $R2 $R1
  StrCpy $R3 0
  _loop:
    StrCpy $R4 $R0 $R2 $R3
    StrCmp $R4 "" _not_found
    StrCmp $R4 $R1 _found
    IntOp $R3 $R3 + 1
    Goto _loop
  _found:
    StrCpy $R0 "1"
    Goto _done
  _not_found:
    StrCpy $R0 "0"
  _done:
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Exch $R0
FunctionEnd

Function un._ToolLensStrReplace
  Exch $R2 ; replacement
  Exch 1
  Exch $R1 ; needle
  Exch 2
  Exch $R0 ; haystack
  Push $R3
  Push $R4
  Push $R5
  Push $R6
  StrLen $R3 $R1
  StrCpy $R4 ""
  _rloop:
    StrCmp $R0 "" _rdone
    StrCpy $R5 $R0 $R3
    StrCmp $R5 $R1 _rmatch
    StrCpy $R6 $R0 1
    StrCpy $R4 "$R4$R6"
    StrCpy $R0 $R0 "" 1
    Goto _rloop
  _rmatch:
    StrCpy $R4 "$R4$R2"
    StrCpy $R0 $R0 "" $R3
    Goto _rloop
  _rdone:
    StrCpy $R0 $R4
    Pop $R6
    Pop $R5
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Exch $R0
FunctionEnd
