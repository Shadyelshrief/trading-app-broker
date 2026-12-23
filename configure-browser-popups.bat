@echo off
setlocal

set "APP_ORIGIN=%~1"
if not defined APP_ORIGIN set "APP_ORIGIN=http://localhost:4200"

net session >nul 2>&1
if errorlevel 1 (
  echo Requesting administrator access...
  powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -ArgumentList '%APP_ORIGIN%' -Verb RunAs"
  exit /b
)

echo Allowing pop-ups and window placement for %APP_ORIGIN%...

reg add "HKLM\SOFTWARE\Policies\Google\Chrome\PopupsAllowedForUrls" /v 1 /t REG_SZ /d "%APP_ORIGIN%" /f >nul || goto :error
reg add "HKLM\SOFTWARE\Policies\Google\Chrome\WindowManagementAllowedForUrls" /v 1 /t REG_SZ /d "%APP_ORIGIN%" /f >nul || goto :error
reg add "HKLM\SOFTWARE\Policies\Microsoft\Edge\PopupsAllowedForUrls" /v 1 /t REG_SZ /d "%APP_ORIGIN%" /f >nul || goto :error
reg add "HKLM\SOFTWARE\Policies\Microsoft\Edge\WindowManagementAllowedForUrls" /v 1 /t REG_SZ /d "%APP_ORIGIN%" /f >nul || goto :error

echo Chrome and Edge policies were configured successfully.
echo Restart both browsers before restoring the workspace.
exit /b 0

:error
echo Failed to configure browser policies.
exit /b 1
