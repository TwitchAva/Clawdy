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

// Musica o video? Windows dice solo "in riproduzione": guardo app, album e, per i browser, il titolo delle finestre.
const BROWSER = /chrome|msedge|edge|firefox|brave|opera|vivaldi|arc/;
const MUSIC_SITES = /youtube music|spotify|soundcloud|deezer|tidal|bandcamp|apple music|amazon music|pandora|radio/;
const VIDEO_SITES = /youtube|netflix|twitch|vimeo|prime video|disney|hbo|dailymotion|facebook|instagram|tiktok|crunchyroll|rai ?play|mediaset|video/;

function classify(j, titles = []) {
  const app = (j.app || '').toLowerCase(), type = (j.type || '').toLowerCase();
  const album = (j.album || '').trim(), artist = j.artist || '';
  if (/spotify|applemusic|itunes|zunemusic|groove|deezer|tidal|amazonmusic|foobar|winamp|musicbee|soundcloud|pandora/.test(app)) return 'music';
  if (BROWSER.test(app)) {
    // Chrome/Edge dichiarano "musica" per qualsiasi cosa: il tipo non è affidabile, guardo il titolo della scheda
    const t = (j.title || '').trim().toLowerCase().slice(0, 40);
    const w = t.length >= 4 ? titles.find((x) => x.toLowerCase().includes(t)) : null;
    if (w) { const lw = w.toLowerCase(); if (MUSIC_SITES.test(lw)) return 'music'; if (VIDEO_SITES.test(lw)) return 'video'; return 'music'; }
    return album || / - topic$/i.test(artist) ? 'music' : 'video';    // scheda in secondo piano: l'album c'è solo per i brani
  }
  if (album || type === 'music' || / - topic$/i.test(artist)) return 'music';
  if (/netflix|primevideo|disney|hbo|vlc|movies|video|mpc|potplayer|plex|kodi|twitch|crunchyroll|zoom|teams|meet/.test(app) || type === 'video') return 'video';
  return 'music';
}

class MediaWatch {
  constructor(onChange, getTitles) { this.onChange = onChange; this.getTitles = getTitles || (() => []); this.proc = null; this.buf = ''; this.last = ''; }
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
    if (!line) return;
    try {
      const j = JSON.parse(line);
      const kind = classify(j, this.getTitles());
      const res = { playing: j.status === 'Playing' && kind === 'music', kind, title: j.title || '', artist: j.artist || '', app: j.app || '', type: j.type || '', hasAlbum: !!(j.album || '').trim() };
      const key = JSON.stringify([res.playing, res.kind, res.title, res.artist]);
      if (key === this.last) return;       // niente di nuovo (la classificazione è rifatta a ogni lettura: se cambi scheda può cambiare)
      this.last = key;
      this.onChange(res);
    } catch {}
  }
  stop() { try { this.proc && this.proc.kill(); } catch {} }
}

module.exports = { MediaWatch, classify };
