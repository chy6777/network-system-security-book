@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0download_file.py" (
    python "%~dp0download_file.py" %*
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/chy6777/network-system-security-book/main/download_file.py' -OutFile "$env:TEMP\download_file.py""
    python "%TEMP%\download_file.py" %*
)
pause
