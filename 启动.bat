@echo off
chcp 65001 >nul
title 军费管理系统
echo ========================================
echo   军费管理系统启动中...
echo ========================================
echo.
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js
    echo 下载地址: https://nodejs.org/
    echo.
    pause
    exit /b 1
)

if not exist node_modules (
    echo 首次启动，正在安装依赖...
    call npm install --no-audit --no-fund
    if %errorlevel% neq 0 (
        echo [错误] 依赖安装失败
        pause
        exit /b 1
    )
)

echo 服务已启动，访问地址: http://localhost:3000
echo 超级管理员账号: admin / admin123
echo 按 Ctrl+C 停止服务
echo.
node server.js
pause
