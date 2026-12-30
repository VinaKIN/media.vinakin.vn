@echo off
setlocal
cd /d "%~dp0.."
echo VinaKIN - Ho so nhan su thu. Chi dung CV gia dinh. Nhan Ctrl+C de dung.
node --import tsx scripts/people-lab.ts --open
if errorlevel 1 pause
