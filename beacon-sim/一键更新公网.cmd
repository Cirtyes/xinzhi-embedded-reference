@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
node "%~dp0publish.cjs"
set "publish_result=%errorlevel%"
if errorlevel 1 echo Please review the output above.
pause
exit /b %publish_result%
