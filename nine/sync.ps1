#requires -Version 7.4
<#
.SYNOPSIS
Install the newest successful 9show preview from GitHub on Windows.
.EXAMPLE
pwsh -NoProfile -File nine/sync.ps1
.EXAMPLE
pwsh -NoProfile -File nine/sync.ps1 -RunId 50534281117 -Destination C:\Tests\9show
#>
[CmdletBinding()]
param(
    [ValidateRange(1, [long]::MaxValue)] [long] $RunId,
    [string] $Destination = (Join-Path $HOME 'Downloads\R9-SI')
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (!$IsWindows) { throw 'Die Desktop-Verknüpfung erfordert Windows.' }
$repository = 'n0t3-droid/R9-SI'
$project = Split-Path -Parent $PSScriptRoot
$root = [IO.Path]::TrimEndingDirectorySeparator($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination))
$linkFile = Join-Path $root 'R9-SI aktuell.lnk'
$shell = New-Object -ComObject WScript.Shell
$gh = (Get-Command gh.exe -CommandType Application | Select-Object -First 1).Source
$git = (Get-Command git.exe -CommandType Application | Select-Object -First 1).Source

function Get-PreviewMetadata([string] $Path) {
    $result = & $gh api "repos/$repository/$Path"
    if ($LASTEXITCODE) { throw "GitHub-Abfrage fehlgeschlagen ($Path)." }
    return ($result | ConvertFrom-Json -Depth 50)
}

function Get-PreviewRun {
    if ($RunId) {
        $run = Get-PreviewMetadata "actions/runs/$RunId"
    } else {
        $runs = Get-PreviewMetadata 'actions/workflows/9show.yml/runs?event=push&status=success&per_page=100'
        $run = $runs.workflow_runs |
            Where-Object { $_.head_branch -like 'preview/9show-*' } |
            Sort-Object -Property id -Descending | Select-Object -First 1
    }
    if (!$run -or $run.status -ne 'completed' -or $run.conclusion -ne 'success' -or
        $run.event -ne 'push' -or $run.head_repository.full_name -ne $repository -or
        $run.path -cne '.github/workflows/9show.yml' -or $run.head_branch -notlike 'preview/9show-*' -or
        $run.head_sha -cnotmatch '^[a-f0-9]{40}$' -or ($RunId -and $run.id -ne $RunId)) {
        throw 'Kein erfolgreich geprüfter Vorschau-Build gefunden.'
    }
    return $run
}

function Assert-PreviewTarget([string] $Path) {
    if ([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReparsePoint) {
        throw "Verknüpfter Zielpfad wird nicht verändert: $Path"
    }
}

function Get-CurrentLinkHash {
    if (!(Test-Path -LiteralPath $linkFile)) { return '' }
    Assert-PreviewTarget $linkFile
    $link = $shell.CreateShortcut($linkFile)
    if ($link.Arguments) { throw 'Eigene Startargumente in der Verknüpfung gefunden.' }
    $relative = [IO.Path]::GetRelativePath($root, $link.TargetPath)
    if ($relative -match '^Build-([0-9]+)\\Spiel\\START\.html$') {
        if ([long]$Matches[1] -gt $run.id) { throw 'Die aktive Version ist neuer.' }
        $current = (Get-Content -LiteralPath (Join-Path (Split-Path $link.TargetPath) 'BUILD.txt') -Raw).Trim()
    } elseif ($relative -match '^Lokal-([a-f0-9]{7,40})\\START\.html$') {
        $current = $Matches[1]
    } else {
        throw 'Die vorhandene Verknüpfung gehört zu einem anderen Ziel.'
    }
    if ($current -notmatch '^[a-f0-9]{7,40}$') { throw 'Aktueller Commit ist unbekannt.' }
    if (!$commit.StartsWith($current)) {
        $status = & $gh api "repos/$repository/compare/$current...$commit" --jq .status
        if ($LASTEXITCODE -or $status -notin 'ahead', 'identical') {
            throw 'Die aktive Fassung enthält andere oder neuere Änderungen.'
        }
    }
    return (Get-FileHash -LiteralPath $linkFile).Hash
}

function Test-PreviewFiles([string] $Directory, [switch] $Extract) {
    $game = Join-Path $Directory 'Spiel'
    if ($Extract) { [void][IO.Directory]::CreateDirectory($game) }
    Assert-PreviewTarget $game
    foreach ($name in 'R9-SI-Offline.zip', 'SHA256SUMS.txt') {
        $asset = @($release.assets | Where-Object name -CEQ $name)
        $file = Join-Path $Directory $name
        Assert-PreviewTarget $file
        if ($asset.Count -ne 1 -or $asset[0].state -ne 'uploaded' -or
            (Get-Item -LiteralPath $file).Length -ne $asset[0].size -or
            "sha256:$((Get-FileHash -LiteralPath $file).Hash)" -ne $asset[0].digest) {
            throw "Release-Datei unvollständig oder verändert: $name"
        }
    }
    $sum = (Get-Content -LiteralPath (Join-Path $Directory 'SHA256SUMS.txt') -Raw).Trim()
    $zipPath = Join-Path $Directory 'R9-SI-Offline.zip'
    if ($sum -notmatch '^([0-9a-f]{64})\s+\*?R9-SI-Offline\.zip$' -or
        (Get-FileHash -LiteralPath $zipPath).Hash -ne $Matches[1]) { throw 'Prüfsumme stimmt nicht.' }

    # Match the flat set packed by .github/workflows/9show.yml. Never extract arbitrary paths.
    $expected = 'BUILD.txt','Eicheninsel.jpg','LICENSE','LIESMICH.txt','R9-SI.html',
                'R9-SI-Studio.html','R9-SI_Mathematik_und_Physik.pdf','START.html'
    $zip = [IO.Compression.ZipFile]::OpenRead($zipPath)
    try {
        if ($zip.Entries.Count -ne $expected.Count) { throw 'Unerwarteter Archivinhalt.' }
        foreach ($name in $expected) {
            $entry = $zip.GetEntry($name)
            if (!$entry -or !$entry.Length) { throw "Fehlender Inhalt: $name" }
            $file = Join-Path $game $name
            if ($Extract) { [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $file, $false) }
            Assert-PreviewTarget $file
            $stream = $entry.Open()
            try { $expectedHash = (Get-FileHash -InputStream $stream).Hash }
            finally { $stream.Dispose() }
            if ((Get-FileHash -LiteralPath $file).Hash -ne $expectedHash) {
                throw "Lokale Datei hat abweichenden Inhalt: $file"
            }
        }
    } finally { $zip.Dispose() }
    if ((Get-Content -LiteralPath (Join-Path $game 'BUILD.txt') -Raw).Trim() -cne $commit) {
        throw 'BUILD.txt gehört zu einem anderen Commit.'
    }
}

function Save-PreviewSource([string] $Output) {
    # A shallow checkout can lack the published commit. Fetch only into disposable storage.
    $source = $project
    & $git -C $source cat-file -e "$commit^{commit}" 2>$null
    if ($LASTEXITCODE) {
        $source = Join-Path $stage 'source.git'
        & $git init --quiet --bare $source
        if ($LASTEXITCODE) { throw 'Temporäres Git-Archiv konnte nicht angelegt werden.' }
        & $git -C $source fetch --quiet --depth=1 --no-tags "https://github.com/$repository.git" $commit
        if ($LASTEXITCODE) { throw 'Quelle konnte nicht geladen werden.' }
    }
    & $git -C $source archive --format=zip "--output=$Output" $commit
    if ($LASTEXITCODE) { throw 'Quellcode-Archiv fehlgeschlagen.' }
}

$run = Get-PreviewRun
$commit = $run.head_sha
$tag = "9show-build-$($run.id)"
$release = Get-PreviewMetadata "releases/tags/$tag"
$ref = Get-PreviewMetadata "git/ref/tags/$tag"
if ($release.draft -or !$release.published_at -or $release.tag_name -cne $tag -or
    $ref.object.type -ne 'commit' -or $ref.object.sha -cne $commit) {
    throw 'Öffentliche Freigabe und geprüfter Commit stimmen nicht überein.'
}
$build = Join-Path $root "Build-$($run.id)"
$start = Join-Path $build 'Spiel\START.html'
[void][IO.Directory]::CreateDirectory($root)
Assert-PreviewTarget $root
$stage = Join-Path $root ('.sync-' + [guid]::NewGuid().ToString('N'))
$mutex = [Threading.Mutex]::new($false, 'Local\R9SI-9show-downloads')
$owned = $false
try {
    try { $owned = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $owned = $true }
    if (!$owned) { throw 'Eine Aktualisierung läuft bereits.' }
    $previous = Get-CurrentLinkHash
    [void][IO.Directory]::CreateDirectory($stage)
    $existing = Test-Path -LiteralPath $build
    if ($existing) {
        Assert-PreviewTarget $build
        Test-PreviewFiles $build
        $sourceZip = Join-Path $build 'Quellcode.zip'
        Assert-PreviewTarget $sourceZip
    } else {
        $package = Join-Path $stage 'package'
        & $gh release download $tag --repo $repository --dir $package -p 'R9-SI-Offline.zip' -p 'SHA256SUMS.txt'
        if ($LASTEXITCODE) { throw 'Download fehlgeschlagen.' }
        Test-PreviewFiles $package -Extract
        $sourceZip = Join-Path $package 'Quellcode.zip'
        Save-PreviewSource $sourceZip
    }
    $sourceArchive = [IO.Compression.ZipFile]::OpenRead($sourceZip)
    try {
        if ($sourceArchive.Comment -cne $commit -or !$sourceArchive.GetEntry('nine/panel.js') -or
            !$sourceArchive.GetEntry('build.js')) { throw 'Quellcode gehört zu einem anderen Build.' }
    } finally { $sourceArchive.Dispose() }
    if (!$existing) { [IO.Directory]::Move($package, $build) }
    if ($previous -ne (Get-CurrentLinkHash)) { throw 'Verknüpfung wurde zwischenzeitlich geändert.' }
    if (!$previous -or $shell.CreateShortcut($linkFile).TargetPath -ne $start) {
        $tempLink = Join-Path $stage 'Start.lnk'
        $link = $shell.CreateShortcut($tempLink)
        $link.TargetPath = $start
        $link.Save()
        if ($shell.CreateShortcut($tempLink).TargetPath -ne $start) { throw 'Startziel ungültig.' }
        [IO.File]::Move($tempLink, $linkFile, [bool]$previous)
    }
    [pscustomobject]@{ RunId=$run.id; Commit=$commit; Release=$release.html_url; Start=$start; Existing=$existing }
} finally {
    if ($owned) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
    if (Test-Path -LiteralPath $stage) {
        $resolved = (Resolve-Path -LiteralPath $stage).Path
        if ($resolved -eq $stage -and [IO.Path]::GetDirectoryName($resolved) -eq $root -and
            [IO.Path]::GetFileName($resolved) -match '^\.sync-[a-f0-9]{32}$') {
            Assert-PreviewTarget $resolved
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}

