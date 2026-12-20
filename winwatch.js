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
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  static System.Collections.Generic.Dictionary<uint,string> procNames = new System.Collections.Generic.Dictionary<uint,string>();
  static string ProcName(uint pid) {
    string n;
    if (procNames.TryGetValue(pid, out n)) return n;
    try { n = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { n = ""; }
    procNames[pid] = n; return n;
  }
  static System.Text.RegularExpressions.Regex toastTitle = new System.Text.RegularExpressions.Regex("notific|benachricht|notificaci|notifica|toast|avis", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
  public static string Scan(uint skip) {
    var sb = new StringBuilder();
    var tb = new StringBuilder();
    string toast = "";
    var diag = new StringBuilder();
    var pops = new StringBuilder();
    IntPtr fgw = GetForegroundWindow();
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      {   // diagnostica: finestre dei processi della shell di Windows (nome classe, titolo di sistema, dimensioni)
        uint dp; GetWindowThreadProcessId(h, out dp);
        if (dp != skip) {
          string dn = ProcName(dp);
          if (dn == "ShellExperienceHost" || dn == "ShellHost" || dn == "NotificationHost") {
            var dc = new StringBuilder(128); GetClassNameW(h, dc, 128);
            var dt = new StringBuilder(256); GetWindowTextW(h, dt, 256);
            int dk; DwmGetWindowAttribute(h, 14, out dk, 4);
            RECT dr; GetWindowRect(h, out dr);
            diag.Append(dn).Append("/").Append(dc.ToString()).Append("/").Append(dt.ToString().Replace(";", " ").Replace("\t", " ")).Append("/v").Append(IsWindowVisible(h) ? 1 : 0).Append("c").Append(dk).Append("/").Append(dr.R - dr.L).Append("x").Append(dr.B - dr.T).Append(";");
          }
        }
      }
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      if (h != fgw && pops.Length < 9000) {   // possibili popup (notifiche di qualsiasi app): finestre sempre-in-primo-piano o "tool" di dimensioni da notifica
        uint pp; GetWindowThreadProcessId(h, out pp);
        if (pp != skip) {
          int pk; DwmGetWindowAttribute(h, 14, out pk, 4);
          RECT pr;
          if (pk == 0 && (DwmGetWindowAttribute(h, 9, out pr, 16) == 0 || GetWindowRect(h, out pr))) {
            int pw = pr.R - pr.L, ph = pr.B - pr.T;
            if (pw >= 20 && pw <= 1300 && ph >= 20 && ph <= 800) {
              var pc = new StringBuilder(128); GetClassNameW(h, pc, 128);
              pops.Append(h.ToInt64()).Append(",").Append(pr.L).Append(",").Append(pr.T).Append(",").Append(pr.R).Append(",").Append(pr.B).Append(",").Append(pc.ToString().Replace(",", " ")).Append(",").Append(ProcName(pp).Replace(",", " ")).Append(",").Append((GetWindowLong(h, -20) & 0xFFFFFF).ToString("x")).Append(";");
            }
          }
        }
      }
      if (toast == "" && h != fgw) {   // il popup di una notifica: finestra della shell di Windows, mai in primo piano
        uint tp; GetWindowThreadProcessId(h, out tp);
        if (tp != skip) {
          var cn = new StringBuilder(128); GetClassNameW(h, cn, 128);
          var tt0 = new StringBuilder(256); GetWindowTextW(h, tt0, 256);
          string pn = null;
          bool byTitle = tt0.Length > 0 && toastTitle.IsMatch(tt0.ToString()) && cn.ToString().IndexOf("CoreWindow") >= 0;
          bool byProc = false;
          if (!byTitle && cn.ToString() == "Windows.UI.Core.CoreWindow") { pn = ProcName(tp); byProc = pn == "ShellExperienceHost" || pn == "ShellHost" || pn == "NotificationHost"; }
          if (byTitle || byProc) {
            int ck; DwmGetWindowAttribute(h, 14, out ck, 4);
            RECT tr;
            if (ck == 0 && (DwmGetWindowAttribute(h, 9, out tr, 16) == 0 || GetWindowRect(h, out tr))) {
              int w = tr.R - tr.L, hh = tr.B - tr.T;
              if (w >= 200 && w <= 1200 && hh >= 50 && hh <= 330)
                toast = tr.L + "," + tr.T + "," + tr.R + "," + tr.B + "," + tt0.ToString().Replace(",", " ").Replace("\t", " ") + "," + cn.ToString() + "," + (pn == null ? ProcName(tp) : pn);
            }
          }
        }
      }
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
    return sb.ToString() + "\t" + Foreground(skip) + "\t" + tb.ToString() + "\t" + Flyout(skip) + "\t" + toast + "\t" + diag.ToString() + "\t" + pops.ToString();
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
  constructor() { this.toast = null; this.toastInfo = ''; this.diag = ''; this.pops = []; this.flyout = null; this.rects = []; this.fg = ''; this.titles = []; this.proc = null; this.buf = ''; }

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
      this.proc.stderr.on('data', (d) => { console.error('[winwatch]', d.toString()); if (this.onErr) this.onErr(d.toString().slice(0, 600)); });
      this.proc.on('exit', () => { this.proc = null; this.rects = []; });
    } catch (e) { console.error('winwatch non avviato:', e.message); }
  }

  parse(line) {
    const parts = line.split('\t');
    this.fg = (parts[1] || '').trim();
    this.titles = (parts[2] || '').split('<|>').map((x) => x.trim()).filter(Boolean);
    const f = (parts[3] || '').trim().split(',').map(Number);
    this.flyout = f.length === 4 && f.every(Number.isFinite) ? f : null;
    const tp = (parts[4] || '').trim().split(',');
    const tr = tp.slice(0, 4).map(Number);
    this.toast = tr.length === 4 && tr.every(Number.isFinite) ? tr : null;
    this.toastInfo = tp.slice(4).join(' | ');
    this.diag = (parts[5] || '').trim();
    this.pops = (parts[6] || '').trim().split(';').filter(Boolean).map((x) => { const f = x.split(','); return { id: f[0], l: +f[1], t: +f[2], r: +f[3], b: +f[4], cls: f[5] || '', proc: f[6] || '', ex: f[7] || '' }; });
    this.rects = (parts[0] || '').trim().split(';').filter(Boolean).map((s) => {
      const [id, l, t, r, b] = s.split(',');
      return { id, l: +l, t: +t, r: +r, b: +b };
    });
  }

  stop() { try { this.proc && this.proc.kill(); } catch {} }
}

module.exports = { WinWatch };
