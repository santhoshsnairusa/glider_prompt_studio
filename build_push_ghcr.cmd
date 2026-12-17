@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build_push_ghcr.ps1" %*
exit /b %ERRORLEVEL%
