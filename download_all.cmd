@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0download_all.py" (
    python "%~dp0download_all.py" %*
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/chy6777/network-system-security-book/main/download_all.py' -OutFile "$env:TEMP\download_all.py""
    python "%TEMP%\download_all.py" %*
)
pause
