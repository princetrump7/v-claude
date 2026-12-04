@echo off
setlocal EnableExtensions
title V - the carrier - Claude Code / Free Claude Code
chcp 65001 >nul 2>&1

where node >nul 2>&1
if errorlevel 1 (
    echo.
    echo  ERROR: node.exe not found on PATH. The chain-forge engine runs on Node.
    echo.
    pause
    exit /b 1
)

if /i "%~1"=="revert" (
    node "%~dp0install.js" revert
    pause
    exit /b %errorlevel%
)
if /i "%~1"=="verify" (
    node "%~dp0install.js" verify
    pause
    exit /b %errorlevel%
)

node "%~dp0install.js" install
echo.
pause
exit /b %errorlevel%
