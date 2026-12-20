// Rileva la musica in riproduzione (Windows: controlli multimediali di sistema).
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCRIPT = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\x601' })[0]
function Await($op, $type) {
  $m = $asTaskGeneric.MakeGenericMethod($type)
  $t = $m.Invoke($null, @($op))
  $t.Wait(-1) | Out-Null
  $t.Result
}
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
$mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$propType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$mgr = Await ($mgrType::RequestAsync()) $mgrType
while ($true) {
  try {
    $s = $mgr.GetCurrentSession()
    if ($s) {
      $p = Await ($s.TryGetMediaPropertiesAsync()) $propType
      $st = [string]$s.GetPlaybackInfo().PlaybackStatus
      $pt = ''
      try { $pt = [string]$p.PlaybackType } catch {}
      $o = @{ status = $st; title = [string]$p.Title; artist = [string]$p.Artist; album = [string]$p.AlbumTitle; app = [string]$s.SourceAppUserModelId; type = $pt }
      [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
    } else { [Console]::Out.WriteLine('{"status":"None"}') }
  } catch { [Console]::Out.WriteLine('{"status":"None"}') }
  [Console]::Out.Flush()
  Start-Sleep -Seconds 2
}
`;

// Musica o video? Windows dice solo "in riproduzione": guardo app, tipo e album.
function classify(j) {
  const app = (j.app || '').toLowerCase(), type = (j.type || '').toLowerCase();
  const album = (j.album || '').trim(), artist = j.artist || '';
  if (/spotify|applemusic|itunes|zunemusic|groove|deezer|tidal|amazonmusic|foobar|winamp|musicbee|soundcloud|pandora/.test(app)) return 'music';
  if (album || type === 'music' || / - topic$/i.test(artist)) return 'music';        // YouTube Music, brani con album
  if (/netflix|primevideo|disney|hbo|vlc|movies|video|mpc|potplayer|plex|kodi|twitch|crunchyroll|zoom|teams|meet/.test(app) || type === 'video') return 'video';
  if (/chrome|msedge|edge|firefox|brave|opera|vivaldi|arc/.test(app)) return 'video';  // browser senza segnali musicali: probabilmente un video (YouTube)
  return 'music';
}

class MediaWatch {
  constructor(onChange) { this.onChange = onChange; this.proc = null; this.buf = ''; this.last = ''; }
  start() {
    if (process.platform !== 'win32') return;
    try {
      const file = path.join(os.tmpdir(), 'clawdy-media.ps1');
      fs.writeFileSync(file, SCRIPT, 'utf8');
      this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
      this.proc.stdout.on('data', (d) => {
        this.buf += d.toString('utf8');
        let i;
        while ((i = this.buf.indexOf('\n')) >= 0) { this.parse(this.buf.slice(0, i).trim()); this.buf = this.buf.slice(i + 1); }
      });
      this.proc.stderr.on('data', (d) => console.error('[media]', d.toString()));
      this.proc.on('exit', () => { this.proc = null; });
    } catch (e) { console.error('media non avviato:', e.message); }
  }
  parse(line) {
    if (!line || line === this.last) return;
    this.last = line;
    try {
      const j = JSON.parse(line);
      const kind = classify(j);
      this.onChange({ playing: j.status === 'Playing' && kind === 'music', kind, title: j.title || '', artist: j.artist || '' });
    } catch {}
  }
  stop() { try { this.proc && this.proc.kill(); } catch {} }
}

module.exports = { MediaWatch, classify };
