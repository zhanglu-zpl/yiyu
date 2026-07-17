@echo off
cd /d "%~dp0"
echo Starting local preview at http://localhost:5000
echo Keep this window open while viewing the site.
npm.cmd run dev
pause
