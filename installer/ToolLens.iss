; ToolLens Windows Setup Wizard (Inno Setup 6)
; Compiles standalone ToolLens.exe (Tauri v2 GUI) + toollens-backend.exe / toollens.exe (zero-Python CLI/API)

#ifndef SidecarExe
  #define SidecarExe "..\desktop\src-tauri\binaries\toollens-backend-x86_64-pc-windows-gnu.exe"
#endif

#ifndef DesktopExe
  #define DesktopExe "..\desktop\src-tauri\target\release\toollens-desktop.exe"
#endif

#ifndef WebView2Dll
  #define WebView2Dll "..\desktop\src-tauri\target\release\WebView2Loader.dll"
#endif

#define MyAppName "ToolLens"
#define MyAppVersion "3.5.1"
#define MyAppPublisher "Mert Ali Alkan"
#define MyAppURL "https://github.com/MertAlii/ToolLens-Proxy"
#define MyAppExeName "ToolLens.exe"

[Setup]
AppId={{8E74A2B1-6C4E-4B1B-9F2D-5A3D17F8E120}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases
DefaultDirName={localappdata}\Programs\ToolLens
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
WizardStyle=modern
SetupIconFile=..\desktop\src-tauri\icons\icon.ico
UninstallDisplayIcon={app}\ToolLens.ico
UninstallDisplayName={#MyAppName} {#MyAppVersion}
ChangesEnvironment=yes
UsePreviousAppDir=yes
UsePreviousTasks=yes
UsePreviousGroup=yes
CloseApplications=force
CloseApplicationsFilter=ToolLens.exe,toollens-backend.exe,toollens.exe
RestartApplications=yes
Compression=lzma2/ultra64
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=ToolLens-Setup-{#MyAppVersion}-x64

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "turkish"; MessagesFile: "compiler:Languages\Turkish.isl"

[Tasks]
Name: "addtopath"; Description: "Add ToolLens CLI (toollens) to User PATH (recommended)"; GroupDescription: "Additional tasks:"; Flags: checkedonce
Name: "autostart"; Description: "Launch ToolLens automatically at Windows login"; GroupDescription: "Additional tasks:"; Flags: unchecked
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: checkedonce

[Files]
Source: "{#DesktopExe}"; DestDir: "{app}"; DestName: "ToolLens.exe"; Flags: ignoreversion
Source: "..\desktop\src-tauri\icons\icon.ico"; DestDir: "{app}"; DestName: "ToolLens.ico"; Flags: ignoreversion
Source: "{#WebView2Dll}"; DestDir: "{app}"; DestName: "WebView2Loader.dll"; Flags: ignoreversion
Source: "{#SidecarExe}"; DestDir: "{app}"; DestName: "toollens-backend.exe"; Flags: ignoreversion
Source: "{#SidecarExe}"; DestDir: "{app}\bin"; DestName: "toollens.exe"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\ToolLens.ico"; AppUserModelID: "dev.toollens.desktop"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\ToolLens.ico"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Classes\AppUserModelId\dev.toollens.desktop"; ValueType: string; ValueName: "DisplayName"; ValueData: "ToolLens"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\AppUserModelId\dev.toollens.desktop"; ValueType: string; ValueName: "IconUri"; ValueData: "{app}\ToolLens.ico"
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "ToolLens"; ValueData: """{app}\{#MyAppExeName}"" --minimized"; Tasks: autostart; Flags: uninsdeletevalue

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[Code]
const
  EnvSubKey = 'Environment';

function PathListContains(const PathList, Entry: string): Boolean;
var
  NormalizedList, NormalizedEntry: string;
begin
  NormalizedList := ';' + Lowercase(PathList) + ';';
  NormalizedEntry := ';' + Lowercase(RemoveBackslashUnlessRoot(Entry)) + ';';
  Result := Pos(NormalizedEntry, NormalizedList) > 0;
  if not Result then
  begin
    NormalizedEntry := ';' + Lowercase(AddBackslash(Entry)) + ';';
    Result := Pos(NormalizedEntry, NormalizedList) > 0;
  end;
end;

procedure AddDirToUserPath(const DirPath: string);
var
  CurrentPath, CleanDir, UpdatedPath: string;
begin
  CleanDir := RemoveBackslashUnlessRoot(DirPath);
  CurrentPath := '';
  RegQueryStringValue(HKEY_CURRENT_USER, EnvSubKey, 'Path', CurrentPath);

  if PathListContains(CurrentPath, CleanDir) then
    Exit;

  if Trim(CurrentPath) = '' then
    UpdatedPath := CleanDir
  else if CurrentPath[Length(CurrentPath)] = ';' then
    UpdatedPath := CurrentPath + CleanDir
  else
    UpdatedPath := CurrentPath + ';' + CleanDir;

  RegWriteExpandStringValue(HKEY_CURRENT_USER, EnvSubKey, 'Path', UpdatedPath);
end;

procedure RemoveDirFromUserPath(const DirPath: string);
var
  CurrentPath, Remaining, Token, CleanDir, TargetLower, ResultPath: string;
  SemiPos: Integer;
begin
  if not RegQueryStringValue(HKEY_CURRENT_USER, EnvSubKey, 'Path', CurrentPath) then
    Exit;

  CleanDir := RemoveBackslashUnlessRoot(DirPath);
  TargetLower := Lowercase(CleanDir);
  Remaining := CurrentPath;
  ResultPath := '';

  while Remaining <> '' do
  begin
    SemiPos := Pos(';', Remaining);
    if SemiPos > 0 then
    begin
      Token := Copy(Remaining, 1, SemiPos - 1);
      Delete(Remaining, 1, SemiPos);
    end
    else
    begin
      Token := Remaining;
      Remaining := '';
    end;

    if Trim(Token) = '' then
      Continue;

    if Lowercase(RemoveBackslashUnlessRoot(Trim(Token))) = TargetLower then
      Continue;

    if ResultPath = '' then
      ResultPath := Token
    else
      ResultPath := ResultPath + ';' + Token;
  end;

  if ResultPath <> CurrentPath then
    RegWriteExpandStringValue(HKEY_CURRENT_USER, EnvSubKey, 'Path', ResultPath);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Result := '';
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM ToolLens.exe', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM toollens-backend.exe', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if (CurStep = ssPostInstall) and WizardIsTaskSelected('addtopath') then
  begin
    RemoveDirFromUserPath(ExpandConstant('{app}'));
    AddDirToUserPath(ExpandConstant('{app}\bin'));
  end;
end;

function GetToolLensUserDataDir(): string;
var
  HomeDir: string;
begin
  HomeDir := Trim(GetEnv('USERPROFILE'));
  if HomeDir = '' then
    HomeDir := Trim(ExpandConstant('{%USERPROFILE}'));
  if HomeDir <> '' then
    Result := AddBackslash(HomeDir) + '.toollens'
  else
    Result := '';
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  UserDataDir, PromptMsg: string;
begin
  if (CurUninstallStep = usUninstall) and (not UninstallSilent) then
  begin
    UserDataDir := GetToolLensUserDataDir();
    if (UserDataDir <> '') and DirExists(UserDataDir) then
    begin
      if ActiveLanguage() = 'turkish' then
        PromptMsg := 'ToolLens kullanıcı verileri (tarama geçmişi, ayarlar, sohbet kayıtları) de silinsin mi?' + #13#10 + #13#10 + UserDataDir
      else
        PromptMsg := 'Also delete ToolLens user data (scan history, settings, chat logs)?' + #13#10 + #13#10 + UserDataDir;
      if MsgBox(PromptMsg, mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
        DelTree(UserDataDir, True, True, True);
    end;
  end;

  if CurUninstallStep = usPostUninstall then
  begin
    RegDeleteValue(HKEY_CURRENT_USER, 'Software\Microsoft\Windows\CurrentVersion\Run', 'ToolLens');
    RemoveDirFromUserPath(ExpandConstant('{app}\bin'));
    RemoveDirFromUserPath(ExpandConstant('{app}'));
  end;
end;
