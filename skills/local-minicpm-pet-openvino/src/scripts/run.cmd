@echo off
:: run.cmd — local-minicpm-pet-openvino entry script
:: Double-click to run; no need to worry about the PowerShell execution policy
:: All arguments are passed through to run.ps1 (e.g. --china, --status, --stop, --debug, --device GPU)
powershell -ExecutionPolicy Bypass -File "%~dp0run.ps1" %*
if %ERRORLEVEL% neq 0 (
    echo.
    echo Deployment failed with error code: %ERRORLEVEL%
    echo Try running: scripts\run.ps1 --debug for detailed diagnostics
)
pause
