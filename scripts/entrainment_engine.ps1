<#
.SYNOPSIS
    PocketGull Audiophile Neuro-Acoustic Entrainment Studio Engine (96 kHz / 24-bit Stereo).
    Exact 2:1 integer lock to 192 kHz Optical TOSLink (Realtek Digital Output).
    Features:
      * 96,000 Hz / 24-bit PCM Stereo with TPDF triangular dither
      * 2.5s circular overlap-add seamless loop (zero seam dip or click)
      * Tube warmth saturation, Bauer HRTF crossfeed, subtle stereo purr breath-pan
      * Calibrated -9.0 dBFS studio headroom
#>

param(
    [ValidateSet('focus10', 'focus15', 'purr', 'gamma40', 'schumann', 'canoe', 'stillwater', 'benchcraft', 'goldseam', 'hearthgift')]
    [string]$Preset = 'focus10',

    [int]$DurationSec = 300,

    [ValidateRange(0.0, 1.0)]
    [double]$Volume = 0.70,

    [switch]$Background,
    [switch]$ForceRebuild,
    [switch]$BuildOnly,
    [switch]$Stop
)

$ErrorActionPreference = 'Stop'
$soundDir = Join-Path $env:LOCALAPPDATA "PocketGull\Sounds\Entrainment"
if (-not (Test-Path $soundDir)) {
    New-Item -ItemType Directory -Path $soundDir -Force | Out-Null
}
$pidFile = Join-Path $soundDir "entrainment.pid"

function Stop-ExistingEntrainment {
    if (Test-Path $pidFile) {
        try {
            $oldPid = [int](Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
            if ($oldPid -and $oldPid -ne $PID) {
                $proc = Get-Process -Id $oldPid -ErrorAction SilentlyContinue
                if ($proc -and $proc.ProcessName -in @('pwsh', 'powershell')) {
                    Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue
                }
            }
        } catch {}
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
}

if ($Stop) {
    Stop-ExistingEntrainment
    Write-Host "[*] Stopped active entrainment session." -ForegroundColor Yellow
    exit 0
}

$csharp = @'
using System;
using System.IO;

public static class AudiophileEntrainmentSynth96 {
    private const int SampleRate = 96000;
    private const double TargetPeak = 0.3548133892; // -9.0 dBFS studio headroom

    private static double TubeSaturate(double x) {
        if (x > 1.2) return 1.0;
        if (x < -1.2) return -1.0;
        return (3.0 * x / 2.0) * (1.0 - (x * x / 3.0));
    }

    private static void SeamlessCrossfadeLoop(ref double[] L, ref double[] R, double crossfadeSec) {
        int xf = Math.Min(L.Length / 4, (int)(SampleRate * crossfadeSec));
        int outLen = L.Length - xf;
        double[] oL = new double[outLen];
        double[] oR = new double[outLen];
        Array.Copy(L, xf, oL, 0, outLen - xf);
        Array.Copy(R, xf, oR, 0, outLen - xf);
        for (int i = 0; i < xf; i++) {
            double t = (double)i / xf;
            double fadeOut = Math.Cos(t * Math.PI * 0.5);
            double fadeIn  = Math.Sin(t * Math.PI * 0.5);
            int srcTail = outLen + i;
            oL[outLen - xf + i] = L[srcTail] * fadeOut + L[i] * fadeIn;
            oR[outLen - xf + i] = R[srcTail] * fadeOut + R[i] * fadeIn;
        }
        L = oL;
        R = oR;
    }

    private static void NormalizeToHeadroom(double[] L, double[] R, double targetPeak) {
        double maxAbs = 1e-9;
        for (int i = 0; i < L.Length; i++) {
            double al = Math.Abs(L[i]);
            double ar = Math.Abs(R[i]);
            if (al > maxAbs) maxAbs = al;
            if (ar > maxAbs) maxAbs = ar;
        }
        double gain = targetPeak / maxAbs;
        for (int i = 0; i < L.Length; i++) {
            L[i] *= gain;
            R[i] *= gain;
        }
    }

    public static void GenerateStudioBinaural(
        string filePath,
        double baseCarrierHz,
        double beatHz,
        double durationSec,
        bool isIsochronic = false,
        double isochronicHz = 0.0)
    {
        double xfSec = 2.5;
        int totalGen = (int)(SampleRate * (durationSec + xfSec));
        double[] rawL = new double[totalGen];
        double[] rawR = new double[totalGen];

        double leftCarrier  = baseCarrierHz;
        double rightCarrier = isIsochronic ? baseCarrierHz : (baseCarrierHz + beatHz);

        int delaySamples = (int)(0.00028 * SampleRate);
        double crossfeedGain = 0.28;

        Random rng = new Random(528);
        double b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

        for (int i = 0; i < totalGen; i++) {
            double t = (double)i / SampleRate;

            double lSig = 0.50 * Math.Sin(2.0 * Math.PI * leftCarrier * t)
                        + 0.22 * Math.Sin(2.0 * Math.PI * (leftCarrier * 0.5) * t)
                        + 0.18 * Math.Sin(2.0 * Math.PI * (leftCarrier * 2.0) * t)
                        + 0.10 * Math.Sin(2.0 * Math.PI * (leftCarrier * 3.0) * t);

            double rSig = 0.50 * Math.Sin(2.0 * Math.PI * rightCarrier * t)
                        + 0.22 * Math.Sin(2.0 * Math.PI * (rightCarrier * 0.5) * t)
                        + 0.18 * Math.Sin(2.0 * Math.PI * (rightCarrier * 2.0) * t)
                        + 0.10 * Math.Sin(2.0 * Math.PI * (rightCarrier * 3.0) * t);

            if (isIsochronic && isochronicHz > 0) {
                double pulse = 0.5 + 0.5 * Math.Sin(2.0 * Math.PI * isochronicHz * t);
                lSig *= pulse;
                rSig *= pulse;
            }

            double white = (rng.NextDouble() * 2.0 - 1.0);
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            double pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.020;
            b6 = white * 0.115926;

            rawL[i] = TubeSaturate((lSig + pink) * 0.72);
            rawR[i] = TubeSaturate((rSig + pink) * 0.72);
        }

        double[] finalL = new double[totalGen];
        double[] finalR = new double[totalGen];
        for (int i = 0; i < totalGen; i++) {
            double delayedR = (i >= delaySamples) ? rawR[i - delaySamples] : 0.0;
            double delayedL = (i >= delaySamples) ? rawL[i - delaySamples] : 0.0;
            finalL[i] = rawL[i] + delayedR * crossfeedGain;
            finalR[i] = rawR[i] + delayedL * crossfeedGain;
        }

        SeamlessCrossfadeLoop(ref finalL, ref finalR, xfSec);
        NormalizeToHeadroom(finalL, finalR, TargetPeak);
        WriteStereo24Wav(filePath, SampleRate, finalL, finalR);
    }

    public static void GenerateStudioPurr(string filePath, double durationSec) {
        double xfSec = 2.5;
        int totalGen = (int)(SampleRate * (durationSec + xfSec));
        double[] raw = new double[totalGen];
        Random rng = new Random(432);

        for (int i = 0; i < totalGen; i++) {
            double t = (double)i / SampleRate;
            double breathCycle = 0.52 + 0.48 * Math.Sin(2.0 * Math.PI * (1.0 / 2.1) * t);
            double purrFlutter = 0.85 + 0.15 * Math.Sin(2.0 * Math.PI * 25.5 * t);

            double h1 = Math.Sin(2.0 * Math.PI * 25.5 * t) * 0.45;
            double h2 = Math.Sin(2.0 * Math.PI * 51.0 * t) * 0.32;
            double h3 = Math.Sin(2.0 * Math.PI * 76.5 * t) * 0.18;
            double h4 = Math.Sin(2.0 * Math.PI * 102.0 * t) * 0.12;
            double h5 = Math.Sin(2.0 * Math.PI * 127.5 * t) * 0.08;
            double rumble = (rng.NextDouble() * 2.0 - 1.0) * 0.012;

            raw[i] = TubeSaturate((h1 + h2 + h3 + h4 + h5 + rumble) * breathCycle * purrFlutter * 0.90);
        }

        // Subtle stereo chest-cavity Haas delay (0.42ms) + slow 0.12 Hz breath-pan modulation
        int haas = (int)(0.00042 * SampleRate);
        double[] finalL = new double[totalGen];
        double[] finalR = new double[totalGen];
        for (int i = 0; i < totalGen; i++) {
            double t = (double)i / SampleRate;
            double pan = 0.5 + 0.09 * Math.Sin(2.0 * Math.PI * 0.12 * t);
            double s = raw[i];
            double sDelayed = (i >= haas) ? raw[i - haas] : 0.0;
            finalL[i] = (0.88 * s + 0.12 * sDelayed) * (1.0 - pan * 0.18);
            finalR[i] = (0.80 * s + 0.20 * sDelayed) * (0.82 + pan * 0.18);
        }

        SeamlessCrossfadeLoop(ref finalL, ref finalR, xfSec);
        NormalizeToHeadroom(finalL, finalR, TargetPeak);
        WriteStereo24Wav(filePath, SampleRate, finalL, finalR);
    }

    private static void WriteStereo24Wav(string filePath, int sampleRate, double[] left, double[] right) {
        int numSamples = left.Length;
        int dataSize = numSamples * 6; // 2ch * 3 bytes (24-bit PCM)
        byte[] buf = new byte[dataSize];
        Random ditherRng = new Random(9600024);
        const double lsb = 1.0 / 8388608.0;

        int pos = 0;
        for (int i = 0; i < numSamples; i++) {
            double dL = (ditherRng.NextDouble() - ditherRng.NextDouble()) * lsb;
            double dR = (ditherRng.NextDouble() - ditherRng.NextDouble()) * lsb;
            int iL = (int)Math.Round(Math.Max(-1.0, Math.Min(1.0, left[i] + dL)) * 8388607.0);
            int iR = (int)Math.Round(Math.Max(-1.0, Math.Min(1.0, right[i] + dR)) * 8388607.0);
            buf[pos]     = (byte)(iL & 0xFF);
            buf[pos + 1] = (byte)((iL >> 8) & 0xFF);
            buf[pos + 2] = (byte)((iL >> 16) & 0xFF);
            buf[pos + 3] = (byte)(iR & 0xFF);
            buf[pos + 4] = (byte)((iR >> 8) & 0xFF);
            buf[pos + 5] = (byte)((iR >> 16) & 0xFF);
            pos += 6;
        }

        string tmpPath = filePath + ".tmp";
        using (FileStream fs = new FileStream(tmpPath, FileMode.Create, FileAccess.Write))
        using (BinaryWriter bw = new BinaryWriter(fs)) {
            bw.Write(System.Text.Encoding.ASCII.GetBytes("RIFF"));
            bw.Write(36 + dataSize);
            bw.Write(System.Text.Encoding.ASCII.GetBytes("WAVE"));
            bw.Write(System.Text.Encoding.ASCII.GetBytes("fmt "));
            bw.Write(16);
            bw.Write((short)1);
            bw.Write((short)2);
            bw.Write(sampleRate);
            bw.Write(sampleRate * 6);
            bw.Write((short)6);
            bw.Write((short)24);
            bw.Write(System.Text.Encoding.ASCII.GetBytes("data"));
            bw.Write(dataSize);
            bw.Write(buf);
        }
        if (File.Exists(filePath)) File.Delete(filePath);
        File.Move(tmpPath, filePath);
    }
}
'@

Add-Type -TypeDefinition $csharp -ErrorAction Stop

$matrixPresets = @('stillwater', 'benchcraft', 'goldseam', 'hearthgift')
if ($matrixPresets -contains $Preset) {
    $scDir = Join-Path $env:LOCALAPPDATA "PocketGull\Sounds\Soundscapes96"
    $wavFile = Join-Path $scDir "soundscape_${Preset}_96k24.wav"
    $scBuilder = "c:\Users\philg\.gemini\antigravity\scratch\flex-shift-guard\windows-clock\build_matrix_soundscapes.ps1"
    if (($ForceRebuild -or (-not (Test-Path $wavFile))) -and (Test-Path $scBuilder)) {
        & $scBuilder -Preset $Preset
    }
} else {
    $wavFile = Join-Path $soundDir "entrainment_studio_$Preset.wav"
    if ($ForceRebuild -or (-not (Test-Path $wavFile))) {
        Write-Host "[+] Synthesizing 96 kHz / 24-bit Stereo Studio Stem for $Preset..." -ForegroundColor Cyan
        switch ($Preset) {
            'focus10' { [AudiophileEntrainmentSynth96]::GenerateStudioBinaural($wavFile, 194.18, 4.5, 45.0) }
            'focus15' { [AudiophileEntrainmentSynth96]::GenerateStudioBinaural($wavFile, 136.10, 1.5, 45.0) }
            'purr'    { [AudiophileEntrainmentSynth96]::GenerateStudioPurr($wavFile, 45.0) }
            'gamma40' { [AudiophileEntrainmentSynth96]::GenerateStudioBinaural($wavFile, 432.0, 0.0, 45.0, $true, 40.0) }
            'schumann'{ [AudiophileEntrainmentSynth96]::GenerateStudioBinaural($wavFile, 432.0, 7.83, 45.0) }
            'canoe'   { [AudiophileEntrainmentSynth96]::GenerateStudioBinaural($wavFile, 216.0, 1.0, 45.0) }
        }
        Write-Host "[OK] 96k/24b stem ready: $wavFile" -ForegroundColor Green
    }
}

if ($BuildOnly) {
    exit 0
}

function Start-EntrainmentPlayback {
    param(
        [string]$Path,
        [int]$TotalSeconds,
        [double]$TargetVolume = 0.70
    )
    Add-Type -AssemblyName PresentationCore
    Stop-ExistingEntrainment
    Set-Content -Path $pidFile -Value $PID -Encoding UTF8
    $player = New-Object System.Windows.Media.MediaPlayer
    try {
        $player.Open([Uri]$Path)
        $player.Volume = 0.0
        $player.Play()
        # Gentle 1.5s fade-in to protect ears and lock Optical TOSLink smoothly
        $fadeSteps = 10
        for ($s = 1; $s -le $fadeSteps; $s++) {
            $player.Volume = $TargetVolume * ($s / $fadeSteps)
            Start-Sleep -Milliseconds 150
        }
        Write-Host "[>] 96k/24b Entrainment Active ($Preset) for $TotalSeconds seconds..." -ForegroundColor Green

        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        while ($sw.Elapsed.TotalSeconds -lt $TotalSeconds) {
            Start-Sleep -Milliseconds 200
            $loopThreshold = if ($player.NaturalDuration.HasTimeSpan) {
                [Math]::Max(1.0, $player.NaturalDuration.TimeSpan.TotalSeconds - 0.12)
            } else {
                44.88
            }
            if ($player.Position.TotalSeconds -ge $loopThreshold) {
                $player.Position = [TimeSpan]::Zero
                $player.Play()
            }
        }

        if ($TargetVolume -gt 0.0) {
            $step = [Math]::Max(0.05, $TargetVolume / 7.0)
            for ($v = $TargetVolume; $v -ge 0.05; $v -= $step) {
                $player.Volume = [Math]::Max(0.0, $v)
                Start-Sleep -Milliseconds 300
            }
        }
        $player.Volume = 0.0
    } finally {
        try { $player.Stop() } catch {}
        try { $player.Close() } catch {}
        if (Test-Path $pidFile) {
            try {
                $recordedPid = [int](Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
                if ($recordedPid -eq $PID) {
                    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
                }
            } catch {}
        }
    }
    Write-Host "[*] Session complete." -ForegroundColor DarkGray
}

if ($Background) {
    $pwshExe = (Get-Command pwsh.exe -ErrorAction SilentlyContinue).Source
    if (-not $pwshExe) { $pwshExe = "powershell.exe" }
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $pwshExe
    $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Preset $Preset -DurationSec $DurationSec -Volume $Volume"
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    [System.Diagnostics.Process]::Start($psi) | Out-Null
    Write-Host "[OK] Launched $Preset 96k/24b studio entrainment in background ($DurationSec sec)." -ForegroundColor Green
    exit 0
}

Start-EntrainmentPlayback -Path $wavFile -TotalSeconds $DurationSec -TargetVolume $Volume
