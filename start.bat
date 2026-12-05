@echo off
rem ===================================================================
rem  PROJECT 18.0  -  Windows launcher
rem
rem  Double-click this file. It starts the Node server inside WSL and
rem  opens the experience at http://localhost:8787
rem
rem  index.html cannot be opened directly (file://): browsers block ES
rem  modules loaded that way, and the AI chapters need the backend.
rem
rem  No paths are hard-coded: the WSL path is derived from where this
rem  file lives, and the default WSL distro is used. Set P18_DISTRO to
rem  override the distro, or P18_WSL_DIR if the project is not visible
rem  inside WSL at the same place (e.g. it lives on a Windows drive).
rem ===================================================================
setlocal

set URL=http://localhost:8787

rem --- resolve the project directory as a WSL path -------------------
if defined P18_WSL_DIR (
  set "PROJ=%P18_WSL_DIR%"
) else (
  for /f "usebackq delims=" %%p in (`wsl.exe wslpath -a "%~dp0" 2^>nul`) do set "PROJ=%%p"
)
if not defined PROJ (
  echo.
  echo   Could not find WSL. Install WSL2 ^(wsl --install^) and try again,
  echo   or set P18_WSL_DIR to the project's Linux path.
  echo.
  pause
  exit /b 1
)
rem strip a trailing slash so run.sh's dirname/.. stays correct
if "%PROJ:~-1%"=="/" set "PROJ=%PROJ:~0,-1%"

if defined P18_DISTRO (
  set "WSL_DISTRO=-d %P18_DISTRO%"
) else (
  set "WSL_DISTRO="
)

title PROJECT 18.0

rem already running? then just open the page
curl.exe -s --noproxy "*" --max-time 2 %URL%/api/health >nul 2>&1
if not errorlevel 1 goto open

echo.
echo   PROJECT 18.0 - starting server...
echo   (close the other window to stop it)
echo.

rem server/run.sh loads nvm first: a non-interactive wsl shell has no node
rem on PATH, so exec'ing node directly here would fail with "command not found"
start "PROJECT 18.0 - server" wsl.exe %WSL_DISTRO% -e bash "%PROJ%/server/run.sh"

rem give node a moment to bind the port
for /l %%i in (1,1,25) do (
  curl.exe -s --noproxy "*" --max-time 1 %URL%/api/health >nul 2>&1
  if not errorlevel 1 goto open
  ping -n 2 127.0.0.1 >nul
)

echo.
echo   Server did not come up. Check the server window for the error.
echo   Usual causes: port 8787 already taken, or DEEPSEEK_API_KEY missing in .env
echo.
pause
exit /b 1

:open
start "" %URL%
exit /b 0
