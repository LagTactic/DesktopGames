@echo off
cd /d "%~dp0"
title Little World
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is needed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)
node server\server.js --open
if errorlevel 1 pause
