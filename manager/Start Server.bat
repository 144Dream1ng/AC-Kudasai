@echo off
setlocal DisableDelayedExpansion
if not exist "%~dp0AC Server.exe" goto missing
if not exist "%~dp0app\node.exe" goto missing
if not exist "%~dp0app\window.xaml" goto missing
if not exist "%~dp0app\server.mjs" goto missing
if /i "%~1"=="--smoke" goto test
start "" "%~dp0AC Server.exe"
exit /b %errorlevel%

:test
start "" /wait "%~dp0AC Server.exe" --smoke
exit /b %errorlevel%

:missing
echo Extract the entire ZIP first. Keep this BAT next to AC Server.exe and the app folder.
pause
exit /b 1
