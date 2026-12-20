$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if(!(Test-Path '../dist/index.html') -or !(Test-Path '../dist/studio.html')){
 Push-Location ..
 try { node build.js; if($LASTEXITCODE){throw 'Build fehlgeschlagen'} } finally { Pop-Location }
}
$baseUrl='http://127.0.0.1:9349'
try {$check=Invoke-RestMethod "$baseUrl/status" -TimeoutSec 2} catch {
 Start-Process -FilePath (Get-Command node.exe).Source -WorkingDirectory $PSScriptRoot -ArgumentList 'server.js' -WindowStyle Hidden
 Start-Sleep -Seconds 1
 $check=Invoke-RestMethod "$baseUrl/status"
}
if(!$check.versions.'/live.js'){throw 'Port 9349 ist belegt'}
$chrome="C:\Program Files\Google\Chrome\Application\chrome.exe"
if(!(Test-Path $chrome)){$chrome="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"}
$dir=Join-Path $env:LOCALAPPDATA 'R9-Tools\Profiles'
if(-not ('NineLayout' -as [type])){
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class NineLayout {
 public struct Rect { public int L,T,R,B; }
 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr dpi);
 [DllImport("user32.dll")] public static extern bool SystemParametersInfo(int action,int param,out Rect rect,int flags);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr win,int cmd);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr win,IntPtr after,int x,int y,int width,int height,int flags);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr win,out Rect rect);
}
"@
}
function Find-NineWindows {
 $found=@{}
 $processes=Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe' OR Name='blender.exe'"
 foreach($proc in $processes){
   if(!$proc.CommandLine -or $proc.CommandLine.Contains('--type=')){continue}
   $role=$null
   foreach($name in 'Game','Studio'){
     if($proc.CommandLine.Contains("$dir\$name")){$role=$name}
   }
   if($proc.Name -eq 'blender.exe' -and $proc.CommandLine.Contains("$PSScriptRoot\art\Village.blend")){$role='Village'}
   if(!$role){continue}
   $app=Get-Process -Id $proc.ProcessId -ErrorAction SilentlyContinue
   if($app -and ($role -ne 'Village' -or !$app.MainWindowHandle -or $app.MainWindowTitle.Contains("$PSScriptRoot\art\Village.blend"))){
     $found[$role]=$app.MainWindowHandle
   }
 }
 return $found
}
$apps=Find-NineWindows
$blender="$env:LOCALAPPDATA\Programs\R9-Tools\blender-5.2.5-windows-x64\blender.exe"
$old=[NineLayout]::SetThreadDpiAwarenessContext([IntPtr](-4))
try {
 $area=New-Object NineLayout+Rect
 if(![NineLayout]::SystemParametersInfo(48,0,[ref]$area,0)){throw 'Keine Bildschirmdaten'}
 $w=$area.R-$area.L
 $h=$area.B-$area.T
 $split=[int]($w*0.60)
 $half=[int]($h/2)
 $tiles=@{Game=@($area.L,$area.T,$split,$h);Studio=@(($area.L+$split),$area.T,($w-$split),$half);Village=@(($area.L+$split),($area.T+$half),($w-$split),($h-$half))}
 foreach($name in 'Game','Studio'){
   if($apps.ContainsKey($name)){continue}
   $url=if($name -eq 'Game'){'index.html'}else{'studio.html?assets'}
   $x,$y,$width,$height=$tiles[$name]
   Start-Process -FilePath $chrome -ArgumentList @("--user-data-dir=""$dir\$name""",'--no-first-run','--no-default-browser-check','--disable-sync',"--window-position=$x,$y","--window-size=$width,$height","--app=$baseUrl/$url")
 }
 if(!$apps.ContainsKey('Village') -and (Test-Path $blender)){
   Start-Process -FilePath $blender -ArgumentList @('--factory-startup','-p',"$split",'0',"$($w-$split)","$($h-$half)","""$PSScriptRoot\art\Village.blend""")
 }
 $until=(Get-Date).AddSeconds(30)
 while((!$apps.Game -or !$apps.Studio -or (!$apps.Village -and (Test-Path $blender))) -and (Get-Date) -lt $until){
   Start-Sleep -Milliseconds 500
   $apps=Find-NineWindows
 }
 foreach($name in 'Village','Studio','Game'){
   $hwnd=$apps[$name]
   if(!$hwnd){Write-Warning "$name fehlt";continue}
   $x,$y,$width,$height=$tiles[$name]
   [void][NineLayout]::ShowWindow($hwnd,9)
   if(![NineLayout]::SetWindowPos($hwnd,[IntPtr]::Zero,$x,$y,$width,$height,64)){throw "Fensterfehler $name"}
 }
 Start-Sleep -Milliseconds 500
 foreach($name in 'Game','Studio','Village'){
   if(!$apps[$name]){continue}
   $r=New-Object NineLayout+Rect
   if(![NineLayout]::GetWindowRect($apps[$name],[ref]$r)){throw "$name nicht erreichbar"}
   $actual=@($r.L,$r.T,($r.R-$r.L),($r.B-$r.T)) -join ','
   Write-Output "$name $actual"
   if($actual -ne ($tiles[$name] -join ',')){Write-Warning "$name weicht wegen Fenstergroesse vom Raster ab"}
 }
} finally {
 [void][NineLayout]::SetThreadDpiAwarenessContext($old)
}
