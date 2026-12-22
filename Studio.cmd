@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\electron\package.json" (
  echo Run npm ci at the shuyuvideo root first.
  pause
  exit /b 1
)
call npm.cmd run studio
if errorlevel 1 pause
