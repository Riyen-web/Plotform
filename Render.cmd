@echo off
setlocal
if "%~1"=="" (
 echo Drop a Plotform Blender scene GLB onto this file.
 pause
 exit /b 1
)
set "engine=blender.exe"
if exist "%ProgramFiles%\Blender Foundation\Blender 4.5\blender.exe" set "engine=%ProgramFiles%\Blender Foundation\Blender 4.5\blender.exe"
if exist "%~dp0.cache\blender-4.5.9-windows-x64\blender.exe" set "engine=%~dp0.cache\blender-4.5.9-windows-x64\blender.exe"
"%engine%" -b --factory-startup --python-exit-code 1 -P "%~dp0tools\render.py" -- "%~f1" 2200
if errorlevel 1 (
 echo Please check Blender 4.5 is installed and you exported a Blender scene with a camera.
 pause
 exit /b 1
)
echo Saved the PNG and Blender file beside the GLB.
if not defined PLOTFORM_BATCH pause
