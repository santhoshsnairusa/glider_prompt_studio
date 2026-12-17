@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0depoly_local.ps1" %*
exit /b %ERRORLEVEL%
