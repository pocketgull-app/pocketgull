# PocketGull Quiet Workshop Audio Hook (48 kHz Stereo TOSLink)
# Fires when an Antigravity turn completes (Stop event).
# Spawns a zero-blocking detached PlaySync() so the full harmonic tail rings cleanly.

param()

$ErrorActionPreference = "SilentlyContinue"

# 1. Read Antigravity Stop context
$stdinRaw = ""
try {
    if ([Console]::IsInputRedirected) {
        $stdinRaw = [Console]::In.ReadToEnd()
    }
} catch {}

$context = $null
if (-not [string]::IsNullOrWhiteSpace($stdinRaw)) {
    try { $context = $stdinRaw | ConvertFrom-Json } catch {}
}

$workspacePath = ""
if ($context -and $context.workspacePaths -and $context.workspacePaths.Count -gt 0) {
    $workspacePath = [string]$context.workspacePaths[0]
}

# 2. Project voice + circadian night selection (-18 dBFS warm roll-off 19:30-08:00)
$soundsDir = Join-Path $env:LOCALAPPDATA "PocketGull\Sounds"
$now = Get-Date
$mins = $now.Hour * 60 + $now.Minute
$isNight = ($mins -ge 1170 -or $mins -lt 480)

$projectName = "General Sanctuary"
$levelName = "Milestone Unlocked"
$baseName = "pocketgull_528hz_notification"

if ($workspacePath -like "*pocketgull-typeface*") {
    $projectName = "PocketGull Typefoundry"
    $baseName = "pocketgull_ceramic_chime"
    $levelName = "Foundry Proof (Ceramic 48k)"
} elseif ($workspacePath -like "*flex-shift-guard*") {
    $projectName = "FlexShiftGuard"
    $baseName = "pocketgull_432hz_asterisk"
    $levelName = "Shift Sanctuary (432Hz 48k)"
} elseif ($workspacePath -like "*pocketgull*" -or $workspacePath -like "*pg2*") {
    $projectName = "PocketGull"
    $baseName = "pocketgull_ocean_chord"
    $levelName = "Quest Victory (Ocean Chord 48k)"
} elseif ($workspacePath -like "*monastic*" -or $workspacePath -like "*photo*") {
    $projectName = "Monastic Scriptorium"
    $baseName = "pocketgull_432hz_asterisk"
    $levelName = "Folio Illuminated (432Hz 48k)"
}

$soundFile = if ($isNight) { "${baseName}_night.wav" } else { "${baseName}.wav" }
$hiresFile = if ($isNight) { "${baseName}_night_96k24.wav" } else { "${baseName}_96k24.wav" }
$hiresPath = Join-Path (Join-Path $soundsDir "HiRes96") $hiresFile
$soundToPlay = Join-Path $soundsDir $soundFile
if (-not (Test-Path $soundToPlay)) {
    $soundToPlay = Join-Path $soundsDir "${baseName}.wav"
}

$hiresPlayerPy = "c:\Users\philg\.gemini\antigravity\scratch\flex-shift-guard\windows-clock\play_hires_wav.py"
$pythonwExe = "C:\Users\philg\AppData\Local\Programs\Python\Python313\pythonw.exe"

# Detached zero-blocking playback: prefer 96 kHz / 24-bit Stereo via winmm.dll, fallback to 48k16 SoundPlayer
if ((Test-Path $hiresPath) -and (Test-Path $hiresPlayerPy) -and (Test-Path $pythonwExe)) {
    try {
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $pythonwExe
        $psi.Arguments = "`"$hiresPlayerPy`" `"$hiresPath`""
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true
        [void][System.Diagnostics.Process]::Start($psi)
        $soundToPlay = $hiresPath
    } catch {}
} elseif (Test-Path $soundToPlay) {
    try {
        $safePath = $soundToPlay.Replace("'", "''")
        $psExe = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $psExe
        $psi.Arguments = "-NoProfile -NonInteractive -WindowStyle Hidden -Command `"(New-Object System.Media.SoundPlayer '$safePath').PlaySync()`""
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true
        [void][System.Diagnostics.Process]::Start($psi)
    } catch {}
}

# 3. Log to Daily Resonance
try {
    $journalDir = Join-Path $env:USERPROFILE ".gemini\acoustic_journal"
    if (-not (Test-Path $journalDir)) {
        New-Item -ItemType Directory -Path $journalDir -Force | Out-Null
    }
    $today = Get-Date -Format "yyyy-MM-dd"
    $journalFile = Join-Path $journalDir "resonance_$today.jsonl"
    $entry = [ordered]@{
        timestamp      = (Get-Date).ToString("o")
        project        = $projectName
        questLevel     = $levelName
        voice          = (Split-Path -Leaf $soundToPlay)
        nightMode      = $isNight
        workspace      = $workspacePath
        conversationId = if ($context) { $context.conversationId } else { "" }
    }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::AppendAllText($journalFile, ($entry | ConvertTo-Json -Compress) + "`n", $utf8NoBom)
} catch {}

# 4. Antigravity Stop Hook Response (strict protojson)
[Console]::Out.Write('{"decision":"allow"}')
