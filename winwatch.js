// Legge posizione e dimensione delle finestre aperte su Windows, senza moduli nativi:
// un PowerShell resta acceso e stampa l'elenco ogni 200 ms.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCRIPT = `
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class WinScan {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  public static string Foreground(uint skip) {
    IntPtr h = GetForegroundWindow();
    uint pid; GetWindowThreadProcessId(h, out pid);
    if (h == IntPtr.Zero || pid == skip) return "";
    var s = new StringBuilder(256); GetWindowTextW(h, s, 256);
    return s.ToString().Replace("\t", " ");
  }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  // Menu Start / ricerca / centro notifiche: finestre "CoreWindow" in primo piano -> ne dà il rettangolo
  public static string Flyout(uint skip) {
    IntPtr h = GetForegroundWindow(); if (h == IntPtr.Zero) return "";
    uint pid; GetWindowThreadProcessId(h, out pid); if (pid == skip) return "";
    var c = new StringBuilder(128); GetClassNameW(h, c, 128);
    if (c.ToString() != "Windows.UI.Core.CoreWindow") return "";
    RECT r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) return "";
    return r.L + "," + r.T + "," + r.R + "," + r.B;
  }
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", EntryPoint="GetWindowLongW")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int GetWindowTextLengthW(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  public static string Scan(uint skip) {
    var sb = new StringBuilder();
    var tb = new StringBuilder();
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      if (GetWindowTextLengthW(h) == 0) return true;
      if ((GetWindowLong(h, -20) & 0x80) != 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pid == skip) return true;
      int cloaked; DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (cloaked != 0) return true;
      RECT r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) return true;
      var tt = new StringBuilder(256); GetWindowTextW(h, tt, 256); tb.Append(tt.ToString().Replace("\t", " ")).Append("<|>");
      sb.Append(h.ToInt64()).Append(',').Append(r.L).Append(',').Append(r.T).Append(',').Append(r.R).Append(',').Append(r.B).Append(';');
      return true;
    }, IntPtr.Zero);
    return sb.ToString() + "\t" + Foreground(skip) + "\t" + tb.ToString() + "\t" + Flyout(skip);
  }
}
"@
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[WinScan]::SetProcessDPIAware() | Out-Null
while ($true) {
  [Console]::Out.WriteLine([WinScan]::Scan([uint32]$args[0]))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 50
}
`;

class WinWatch {
  constructor() { this.flyout = null; this.rects = []; this.fg = ''; this.titles = []; this.proc = null; this.buf = ''; }

  start() {
    if (process.platform !== 'win32') return;
    try {
      const file = path.join(os.tmpdir(), 'clawdy-winscan.ps1');
      fs.writeFileSync(file, SCRIPT, 'utf8');
      this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, String(process.pid)], { windowsHide: true });
      this.proc.stdout.on('data', (d) => {
        this.buf += d.toString('utf8');
        let i;
        while ((i = this.buf.indexOf('\n')) >= 0) { this.parse(this.buf.slice(0, i)); this.buf = this.buf.slice(i + 1); }
      });
      this.proc.stderr.on('data', (d) => console.error('[winwatch]', d.toString()));
      this.proc.on('exit', () => { this.proc = null; this.rects = []; });
    } catch (e) { console.error('winwatch non avviato:', e.message); }
  }

  parse(line) {
    const parts = line.split('\t');
    this.fg = (parts[1] || '').trim();
    this.titles = (parts[2] || '').split('<|>').map((x) => x.trim()).filter(Boolean);
    const f = (parts[3] || '').trim().split(',').map(Number);
    this.flyout = f.length === 4 && f.every(Number.isFinite) ? f : null;
    this.rects = (parts[0] || '').trim().split(';').filter(Boolean).map((s) => {
      const [id, l, t, r, b] = s.split(',');
      return { id, l: +l, t: +t, r: +r, b: +b };
    });
  }

  stop() { try { this.proc && this.proc.kill(); } catch {} }
}

module.exports = { WinWatch };
