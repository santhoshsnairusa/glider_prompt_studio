@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0pull_deploy_server.ps1" %*
exit /b %ERRORLEVEL%
