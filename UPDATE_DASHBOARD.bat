@echo off
rem One menu for the dashboards: new data, check, back from a test, rebuild after a code change.
cd /d "%~dp0"
if not exist monthly_inbox mkdir monthly_inbox
set PY="venv\Scripts\python.exe"
echo.
echo   1  Update from the Excel files in monthly_inbox (one, two or all files)
echo   2  Only check those files, change nothing
echo   3  Back to the newest data (after a test with an older month)
echo   4  Rebuild all dashboards from the files in use (after a code change)
echo.
choice /c 1234 /n /m "Press 1, 2, 3 or 4: "
if errorlevel 4 goto rebuild
if errorlevel 3 goto back
if errorlevel 2 goto check
%PY% manage.py monthly_update
goto end
:check
%PY% manage.py monthly_update --check
goto end
:back
%PY% manage.py monthly_update --back
goto end
:rebuild
%PY% manage.py monthly_update --rebuild
:end
echo.
pause
