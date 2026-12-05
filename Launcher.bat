@echo off
setlocal EnableExtensions EnableDelayedExpansion
title EFB Feature Launcher
chcp 65001 >nul

set "ROOT=%~dp0"

echo.
echo ============================================================
echo             EFB Feature Launcher
echo ============================================================
echo.
echo Launcher:
echo %ROOT%
echo.


REM ============================================================
REM 1. Check Node.js
REM ============================================================

echo [1/6] Checking Node.js...

where node >nul 2>&1

if errorlevel 1 (
    echo.
    echo [ERROR] Node.js not found.
    echo.
    echo Please install Node.js first.
    echo.
    pause
    exit /b 1
)

for /f "delims=" %%A in ('node --version') do echo       Node.js: %%A

echo.


REM ============================================================
REM 2. Search for Player.js
REM ============================================================

echo [2/6] Searching Player...

set "PLAYER_APP="
set "PLAYER_JS="
set "PLAYER_DIR="

for /r "%ROOT%" %%F in (app.js) do (
    if not defined PLAYER_APP (
        if exist "%%~dpFplayer.js" (
            set "PLAYER_APP=%%~fF"
            set "PLAYER_JS=%%~dpFplayer.js"
            set "PLAYER_DIR=%%~dpF"
        )
    )
)

if not defined PLAYER_APP (
    echo.
    echo [ERROR] Player files not found.
    echo.
    echo Need:
    echo   app.js
    echo   player.js
    echo.
    pause
    exit /b 1
)

echo.
echo       app.js:
echo       !PLAYER_APP!
echo.
echo       player.js:
echo       !PLAYER_JS!
echo.


REM ============================================================
REM 3. CEF
REM ============================================================

echo [3/6] Checking CEF...

set "CEF_DIR=%ROOT%CEF"
set "CEF_BINARY_DIR=%CEF_DIR%\cef_binary"
set "CEF_RELEASE_DIR=%CEF_BINARY_DIR%\Release"
set "CEF_EXE=%CEF_RELEASE_DIR%\cefclient.exe"

echo.
echo       CEF folder:
echo       !CEF_DIR!
echo.
echo       CEF binary:
echo       !CEF_BINARY_DIR!
echo.
echo       Release:
echo       !CEF_RELEASE_DIR!
echo.
echo       cefclient.exe:
echo       !CEF_EXE!
echo.


if not exist "!CEF_DIR!\" (
    echo [ERROR] CEF folder not found:
    echo !CEF_DIR!
    echo.
    pause
    exit /b 1
)


if not exist "!CEF_BINARY_DIR!\" (
    echo [ERROR] cef_binary folder not found:
    echo !CEF_BINARY_DIR!
    echo.
    pause
    exit /b 1
)


if not exist "!CEF_RELEASE_DIR!\" (
    echo [ERROR] Release folder not found:
    echo !CEF_RELEASE_DIR!
    echo.
    pause
    exit /b 1
)


if not exist "!CEF_EXE!" (
    echo [ERROR] cefclient.exe not found:
    echo !CEF_EXE!
    echo.
    pause
    exit /b 1
)

echo       CEF found successfully.
echo.


REM ============================================================
REM 4. Search for MSFS Community / SimBridge
REM ============================================================

echo [4/6] Searching MSFS Community...

set "CFG_STORE=%LOCALAPPDATA%\Packages\Microsoft.FlightSimulator_8wekyb3d8bbwe\LocalCache\UserCfg.opt"
set "CFG_STEAM=%APPDATA%\Microsoft Flight Simulator\UserCfg.opt"
set "CFG_2024=%LOCALAPPDATA%\Packages\Microsoft.Limitless_8wekyb3d8bbwe\LocalCache\UserCfg.opt"

set "COMMUNITY_PATH="
set "SIMBRIDGE_EXE="


if exist "%CFG_STORE%" (
    for /f "tokens=2 delims= " %%A in ('findstr /i "InstalledPackagesPath" "%CFG_STORE%"') do (
        set "PACKAGES_PATH=%%A"
        set "PACKAGES_PATH=!PACKAGES_PATH:"=!"
        set "COMMUNITY_PATH=!PACKAGES_PATH!\Community"
    )
)


if not defined COMMUNITY_PATH (
    if exist "%CFG_STEAM%" (
        for /f "tokens=2 delims= " %%A in ('findstr /i "InstalledPackagesPath" "%CFG_STEAM%"') do (
            set "PACKAGES_PATH=%%A"
            set "PACKAGES_PATH=!PACKAGES_PATH:"=!"
            set "COMMUNITY_PATH=!PACKAGES_PATH!\Community"
        )
    )
)


if not defined COMMUNITY_PATH (
    if exist "%CFG_2024%" (
        for /f "tokens=2 delims= " %%A in ('findstr /i "InstalledPackagesPath" "%CFG_2024%"') do (
            set "PACKAGES_PATH=%%A"
            set "PACKAGES_PATH=!PACKAGES_PATH:"=!"
            set "COMMUNITY_PATH=!PACKAGES_PATH!\Community"
        )
    )
)


if defined COMMUNITY_PATH (

    echo       Community:
    echo       !COMMUNITY_PATH!

    if exist "!COMMUNITY_PATH!\flybywire-externaltools-simbridge\fbw-simbridge.exe" (
        set "SIMBRIDGE_EXE=!COMMUNITY_PATH!\flybywire-externaltools-simbridge\fbw-simbridge.exe"

        echo.
        echo       SimBridge:
        echo       !SIMBRIDGE_EXE!
    ) else (
        echo.
        echo       SimBridge not found.
    )

) else (

    echo       MSFS Community not found.
    echo       SimBridge skipped.

)

echo.


REM ============================================================
REM CEF Profile
REM ============================================================

set "PROFILE_DIR=%USERPROFILE%\.yourceffile\cef_profile"
set "CEF_CACHE=%PROFILE_DIR%\Cache"

if not exist "%PROFILE_DIR%" mkdir "%PROFILE_DIR%" >nul 2>&1
if not exist "%CEF_CACHE%" mkdir "%CEF_CACHE%" >nul 2>&1


REM ============================================================
REM 5. start service
REM ============================================================

echo [5/6] Starting services...
echo.


REM ============================================================
REM Player API
REM ============================================================

echo Starting Player API...

if not exist "!PLAYER_DIR!node_modules\express" (

    echo.
    echo Installing Player dependencies...
    echo.

    pushd "!PLAYER_DIR!"

    call npm install express axios dotenv --registry=https://registry.npmmirror.com

    if errorlevel 1 (
        echo.
        echo [ERROR] Player dependency installation failed.
        echo.
        popd
        pause
        exit /b 1
    )

    popd
)

start "MSFS API" /D "!PLAYER_DIR!" cmd /k "title MSFS API && set CORS_ALLOW_ORIGIN=* && node app.js"

timeout /t 2 /nobreak >nul


REM ============================================================
REM Player
REM ============================================================

echo Starting Player...

start "MSFS Player" /D "!PLAYER_DIR!" cmd /k "title MSFS Player && node player.js"

timeout /t 2 /nobreak >nul


REM ============================================================
REM SimBridge
REM ============================================================

if defined SIMBRIDGE_EXE (

    echo Starting SimBridge...

    start "MSFS SimBridge" "!SIMBRIDGE_EXE!"

    timeout /t 2 /nobreak >nul

)


REM ============================================================
REM CEF Browser
REM ============================================================

echo Starting CEF Browser...

start "MSFS CEF" "!CEF_EXE!" ^
--url=https://www.bilibili.com ^
--remote-debugging-port=9222 ^
--remote-allow-origins=* ^
--no-sandbox ^
--enable-gpu ^
--enable-accelerated-2d-canvas ^
--enable-accelerated-video-decode ^
--disable-frame-rate-limit ^
--disable-background-timer-throttling ^
--disable-backgrounding-occluded-windows ^
--disable-renderer-backgrounding ^
--disable-ipc-flooding-protection ^
--disable-context-menu ^
--disable-default-apps ^
--disable-extensions ^
--disable-smooth-scrolling ^
--force-paint ^
--enable-begin-frame-scheduling ^
--disable-throttle-iframe ^
--autoplay-policy=no-user-gesture-required ^
--disable-background-networking ^
--disable-component-update ^
--disable-domain-reliability ^
--disable-speech-api ^
--disable-file-system ^
--disable-hang-monitor ^
--disable-prompt-on-repost ^
--disable-sync ^
--disable-web-security ^
--high-dpi-support=1 ^
--force-device-scale-factor=1 ^
--disk-cache-dir="!CEF_CACHE!" ^
--disk-cache-size=524288000 ^
--user-data-dir="!PROFILE_DIR!" ^
--disable-blink-features=AutomationControlled ^
--disable-site-isolation-trials

timeout /t 3 /nobreak >nul


REM ============================================================
REM WebSocket
REM ============================================================

echo Starting WebSocket...

set "WS_SERVER="
set "WS_DIR="

if exist "!CEF_DIR!\ws-server.js" (

    set "WS_SERVER=!CEF_DIR!\ws-server.js"
    set "WS_DIR=!CEF_DIR!\"

) else (

    echo [ERROR] ws-server.js not found:
    echo !CEF_DIR!\ws-server.js
    echo.
    pause
    exit /b 1

)

echo.
echo       WebSocket:
echo       !WS_SERVER!
echo.


if not exist "!WS_DIR!node_modules" (

    echo Installing WebSocket dependencies...
    echo.

    pushd "!WS_DIR!"

    call npm install

    if errorlevel 1 (
        echo.
        echo [WARNING] WebSocket npm install failed.
        echo.
    )

    popd

)


start "MSFS EFB WebSocket" /D "!WS_DIR!" cmd /k "title MSFS EFB WebSocket && node ws-server.js"

timeout /t 2 /nobreak >nul


REM ============================================================
REM 6. Done
REM ============================================================

echo.
echo ============================================================
echo                  EFB Feature STARTED
echo ============================================================
echo.
echo   Player API       : RUNNING
echo   Player           : RUNNING
echo   CEF Browser      : RUNNING
echo   WebSocket        : RUNNING

if defined SIMBRIDGE_EXE (
    echo   SimBridge        : RUNNING
)

echo.
echo   CEF:
echo   !CEF_EXE!
echo.
echo   WebSocket:
echo   !WS_SERVER!
echo.
echo ============================================================
echo.
echo   Press any key to close all services.
echo.
echo ============================================================
echo.

pause >nul


REM ============================================================
REM Close
REM ============================================================

echo.
echo Closing EFB services...
echo.


REM CEF
taskkill /F /IM cefclient.exe /T >nul 2>&1


REM SimBridge
taskkill /F /IM fbw-simbridge.exe /T >nul 2>&1


REM Open by this launcher
taskkill /F /IM cmd.exe /T >nul 2>&1


exit /b 0

/Copyright (c) 2026 ASTSIM