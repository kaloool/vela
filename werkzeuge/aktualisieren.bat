@echo off
chcp 65001 >nul
title Vela-Update
cd /d "%~dp0.."
echo.
echo  ==================================================
echo    VELA wird aktualisiert (Electron %1)
echo    Bitte dieses Fenster nicht schliessen.
echo  ==================================================
echo.
if "%~1"=="" goto fehler
rem Warten, bis Vela ganz zu ist
if "%~3"=="" goto los
:warten
tasklist /fi "PID eq %3" 2>nul | find "%3" >nul && (timeout /t 1 /nobreak >nul & goto warten)
:los
timeout /t 2 /nobreak >nul
echo [1/3] Neue Chromium-Version laden ...
call npm install --save-dev electron@%1 || goto fehler
if /i "%2"=="ordner" goto ordner
echo.
echo [2/3] Vela neu bauen (dauert ein paar Minuten) ...
call npm run dist || goto fehler
echo.
echo [3/3] Installieren ...
set "SETUP="
for /f "delims=" %%f in ('dir /b /o-d "dist\Vela-Setup-*.exe" 2^>nul') do if not defined SETUP set "SETUP=dist\%%f"
if not defined SETUP goto fehler
"%SETUP%" /S --force-run
echo Fertig! Vela startet gleich wieder.
timeout /t 3 >nul
exit /b 0
:ordner
echo [2/2] Vela starten ...
start "" "%~dp0..\node_modules\electron\dist\electron.exe" "%~dp0.."
exit /b 0
:fehler
echo.
echo  Das Update hat leider nicht geklappt. Vela startet in der alten Version.
echo  (Zeig Claude ein Foto von diesem Fenster, dann finden wir den Fehler.)
pause
if /i "%2"=="installer" (if exist "%LOCALAPPDATA%\Programs\vela\Vela.exe" (start "" "%LOCALAPPDATA%\Programs\vela\Vela.exe") else (start "" "%LOCALAPPDATA%\Programs\leuchtfeuer\Vela.exe")) else (start "" "%~dp0..\node_modules\electron\dist\electron.exe" "%~dp0..")
exit /b 1
