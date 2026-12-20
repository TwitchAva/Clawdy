// Rileva le notifiche di Windows (toast) per commentarle. Il testo letto resta in memoria,
// serve solo a riconoscere l'app; non viene salvato né inviato da nessuna parte.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCRIPT = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();' -Name D -Namespace W
[W.D]::SetProcessDPIAware() | Out-Null
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\x601' })[0]
function Await($op, $type) {
  $m = $asTaskGeneric.MakeGenericMethod($type)
  $t = $m.Invoke($null, @($op))
  $t.Wait(-1) | Out-Null
  $t.Result
}
function Emit($o) {
  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
}

# 1) Elenco notifiche di Windows (serve il permesso in Impostazioni > Privacy > Notifiche): dà il nome dell'app
$listener = $null
try {
  [Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
  $l = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
  $acc = Await ($l.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus])
  if ([string]$acc -eq 'Allowed') { $listener = $l }
} catch {}

$seen = @{}
$first = $true
$root = [System.Windows.Automation.AutomationElement]::RootElement
$cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'Windows.UI.Core.CoreWindow')
$present = $false
$lastRect = ''
$tick = 0

while ($true) {
  # 2) Il popup della notifica sullo schermo: dove si trova (anche mentre scivola dentro e fuori) e cosa dice
  try {
    $found = $null
    foreach ($w in $root.FindAll([System.Windows.Automation.TreeScope]::Children, $cond)) {
      if ($w.Current.Name -match 'notific|benachrichtigung') { $found = $w; break }
    }
    if ($found) {
      $b = $found.Current.BoundingRectangle
      $rect = @([int]$b.Left, [int]$b.Top, [int]$b.Right, [int]$b.Bottom)
      $key = $rect -join ','
      if ($b.Width -gt 0) {
        if (-not $present) {
          $texts = @()
          foreach ($e in $found.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)) {
            if ($e.Current.ControlType.ProgrammaticName -eq 'ControlType.Text' -and $e.Current.Name) { $texts += $e.Current.Name }
          }
          Emit @{ t = 'toast'; text = ($texts -join ' | '); rect = $rect }
          $present = $true; $lastRect = $key
        } elseif ($key -ne $lastRect) {
          Emit @{ t = 'rect'; rect = $rect }
          $lastRect = $key
        }
      }
    } elseif ($present) {
      Emit @{ t = 'gone' }
      $present = $false; $lastRect = ''
    }
  } catch {}

  # (ogni mezzo secondo circa) nuove notifiche dall'elenco di Windows
  $tick++
  if ($listener -and ($tick % 5 -eq 0)) {
    try {
      $listType = [System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]
      $list = Await ($listener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) $listType
      foreach ($n in $list) {
        if (-not $seen.ContainsKey($n.Id)) {
          $seen[$n.Id] = $true
          if (-not $first) { Emit @{ t = 'app'; text = [string]$n.AppInfo.DisplayInfo.DisplayName } }
        }
      }
      $first = $false
    } catch { $listener = $null }
  }
  Start-Sleep -Milliseconds 100
}
`;

class NotifyWatch {
  constructor(onNotify) { this.onNotify = onNotify; this.proc = null; this.buf = ''; }
  start() {
    if (process.platform !== 'win32') return;
    try {
      const file = path.join(os.tmpdir(), 'clawdy-notify.ps1');
      fs.writeFileSync(file, SCRIPT, 'utf8');
      this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
      this.proc.stdout.on('data', (d) => {
        this.buf += d.toString('utf8');
        let i;
        while ((i = this.buf.indexOf('\n')) >= 0) { this.parse(this.buf.slice(0, i).trim()); this.buf = this.buf.slice(i + 1); }
      });
      this.proc.on('exit', () => { this.proc = null; });
    } catch (e) { console.error('notify non avviato:', e.message); }
  }
  parse(line) { try { this.onNotify(JSON.parse(line)); } catch {} }
  stop() { try { this.proc && this.proc.kill(); } catch {} }
}

module.exports = { NotifyWatch };
