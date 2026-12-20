param(
    [Parameter(Mandatory)][ValidatePattern('^afterline-build-[0-9]+-[0-9]+$')][string]$Tag,
    [string]$Downloads = (Join-Path $env:USERPROFILE 'Downloads/R9-SI')
)
$ErrorActionPreference = 'Stop'
$repository = 'n0t3-droid/R9-SI'
$null = New-Item -ItemType Directory -Force $Downloads
$release = Join-Path $Downloads $Tag
$stage = Join-Path $Downloads ('.afterline-' + [guid]::NewGuid())
$null = New-Item -ItemType Directory $stage
try {
    gh release download $Tag --repo $repository --dir $stage --pattern 'AFTERLINE-Offline.zip' --pattern 'Quellcode.zip' --pattern 'SHA256SUMS.txt'
    if ($LASTEXITCODE) { throw 'Download fehlgeschlagen' }
    foreach ($file in 'AFTERLINE-Offline.zip', 'Quellcode.zip') {
        $pattern = '^([a-fA-F0-9]{64})  ' + [regex]::Escape($file) + '$'
        $lines = @(Get-Content (Join-Path $stage 'SHA256SUMS.txt') | Where-Object { $_ -match $pattern })
        if ($lines.Count -ne 1 -or $lines[0] -notmatch $pattern) { throw "Prüfsumme fehlt: $file" }
        $expected = $Matches[1]
        if ((Get-FileHash (Join-Path $stage $file)).Hash -ne $expected) { throw "Prüfsumme falsch: $file" }
    }
    Expand-Archive -LiteralPath (Join-Path $stage 'AFTERLINE-Offline.zip') -DestinationPath (Join-Path $stage 'Spiel')
    foreach ($file in 'Spiel/index.html','Spiel/studio.html','Spiel/BUILD.txt') {
        if (!(Test-Path -LiteralPath (Join-Path $stage $file) -PathType Leaf)) { throw "Spiel unvollständig: $file" }
    }
    if (Test-Path -LiteralPath $release) {
        foreach ($file in 'AFTERLINE-Offline.zip','Quellcode.zip','Spiel/index.html','Spiel/studio.html','Spiel/BUILD.txt','Spiel/LICENSE') {
            if ((Get-FileHash (Join-Path $release $file)).Hash -ne (Get-FileHash (Join-Path $stage $file)).Hash) { throw "Lokale Datei weicht ab: $file" }
        }
    } else {
        [IO.Directory]::Move($stage, $release)
    }
    $linkPath = Join-Path $Downloads 'AFTERLINE aktuell.lnk'
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($linkPath)
    $link.TargetPath = Join-Path $release 'Spiel/index.html'
    $link.WorkingDirectory = Join-Path $release 'Spiel'
    $link.Save()
    Write-Output $link.TargetPath
} finally {
    if ((Test-Path -LiteralPath $stage) -and ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($stage)) -eq [IO.Path]::GetFullPath($Downloads)) -and ([IO.Path]::GetFileName($stage) -match '^\.afterline-[0-9a-f-]{36}$')) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}
