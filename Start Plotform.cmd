@echo off
cd /d "%~dp0"
node demo.mjs --open
if errorlevel 1 pause
