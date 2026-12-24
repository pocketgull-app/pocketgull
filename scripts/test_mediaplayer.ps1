# Test WASAPI MediaPlayer robust continuous playback
Add-Type -AssemblyName PresentationCore

$soundDir = Join-Path $env:LOCALAPPDATA "PocketGull\Sounds\Entrainment"
$wavFile = Join-Path $soundDir "entrainment_studio_focus10.wav"

$player = New-Object System.Windows.Media.MediaPlayer
$sub = $null
try {
    $player.Open([Uri]$wavFile)

    # Event handler for seamless looping (must be unregistered on the owning STA thread before exit)
    $script:isPlaying = $true
    $sub = Register-ObjectEvent -InputObject $player -EventName "MediaEnded" -Action {
        $Event.Sender.Position = [TimeSpan]::Zero
        $Event.Sender.Play()
    }

    $player.Volume = 0.7
    $player.Play()
    Write-Host "MediaPlayer playing on WASAPI. Testing coexistence with other sounds..."

    # Now play a sound with SoundPlayer to prove it DOES NOT interrupt MediaPlayer
    Start-Sleep -Seconds 3
    $chime = Join-Path $env:LOCALAPPDATA "PocketGull\Sounds\pocketgull_ceramic_chime.wav"
    if (Test-Path $chime) {
        Write-Host "Playing ceramic chime via SoundPlayer..."
        $sp = New-Object System.Media.SoundPlayer($chime)
        $sp.Play()
    }

    Start-Sleep -Seconds 5
    Write-Host "Checking MediaPlayer status: Position = $($player.Position.TotalSeconds)s"
} finally {
    if ($sub) {
        Unregister-Event -SourceIdentifier $sub.Name -ErrorAction SilentlyContinue
        Remove-Job -Id $sub.Id -Force -ErrorAction SilentlyContinue
    }
    try { $player.Stop() } catch {}
    try { $player.Close() } catch {}
}
Write-Host "Test complete!"
