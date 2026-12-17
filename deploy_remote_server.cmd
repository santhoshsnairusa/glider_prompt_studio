@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy_remote_server.ps1" %*
exit /b %ERRORLEVEL%
