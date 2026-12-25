; Pemasang Windows (Inno Setup). Jalankan setelah PyInstaller membuat dist\RemoLife.exe.
[Setup]
AppId={{8E2B7C41-5D0A-4F6E-9C3B-1A7D4E90B2C5}
AppName=RemoLife
AppVersion=1.0.0
AppPublisher=RemoLife
DefaultDirName={autopf}\RemoLife
DefaultGroupName=RemoLife
UninstallDisplayIcon={app}\RemoLife.exe
OutputDir=dist
OutputBaseFilename=RemoLife-Setup
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes

[Tasks]
Name: desktopicon; Description: "Ikon di desktop"

[Files]
Source: "dist\RemoLife.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\RemoLife"; Filename: "{app}\RemoLife.exe"
Name: "{autodesktop}\RemoLife"; Filename: "{app}\RemoLife.exe"; Tasks: desktopicon

[Run]
; agar ponsel di jaringan yang sama bisa tersambung
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=RemoLife dir=in action=allow program=""{app}\RemoLife.exe"" profile=private"; Flags: runhidden
Filename: "{app}\RemoLife.exe"; Description: "Buka RemoLife"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "netsh"; Parameters: "advfirewall firewall delete rule name=RemoLife"; Flags: runhidden; RunOnceId: "firewall"

[UninstallDelete]
Type: files; Name: "{userstartup}\RemoLife.cmd"
