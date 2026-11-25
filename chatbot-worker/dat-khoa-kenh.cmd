@echo off
rem Chay dat-khoa-kenh.ps1 (dat khoa kenh Messenger, Zalo, Telegram va bat kenh). Go: .\dat-khoa-kenh.cmd
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dat-khoa-kenh.ps1"
