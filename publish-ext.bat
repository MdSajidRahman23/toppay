@echo off
cd /d "%~dp0"
set "EXT=..\toppay-ext"
if exist "%EXT%\manifest.json" goto HAVE
echo.
echo Extension folder er path likho ba paste koro - jekhane manifest.json ache.
echo Quote dewa lagbe na. Space thakleo problem nai.
set /p "EXT=Path: "
set "EXT=%EXT:"=%"
:HAVE
if exist "%EXT%\manifest.json" goto RUN
echo.
echo ERROR: oi folder e manifest.json pawa jayni. Kichu push hoyni.
pause
exit /b 1
:RUN
python tools\publish_ext.py "%EXT%"
if not errorlevel 1 goto PUSH
py tools\publish_ext.py "%EXT%"
if not errorlevel 1 goto PUSH
echo.
echo FAILED - upore error ta dekho. Kichu push hoyni.
pause
exit /b 1
:PUSH
git add .
git commit -m "v3.19.22: strict bKash font verification"
git push
echo.
echo SHESH. Ekhon browser e ext-manifest.json e version dekho.
pause
