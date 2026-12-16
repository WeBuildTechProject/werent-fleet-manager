# Pubblicazione del sito NUOVO (motore del gestionale) su www.werentsrl.com (decisione del responsabile del 16/12/2026).
# Uso, dalla cartella del gestionale:
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-produzione.ps1 -Prova          (non pubblica)
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-produzione.ps1                 (pubblica)
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-produzione.ps1 -TornaIndietro  (versione di prima)
# Altre opzioni:
#   -TornaIndietro -SitoVecchio    torna all'ultima versione con RentHub, anche dopo piu' pubblicazioni del sito nuovo
#   -TornaIndietro -Versione <id>  torna a una versione precisa (gli ID sono in deploy\rilasci-sito.log)
#   -TornaIndietro -Prova          dice solo a quale versione tornerebbe
#   -PrenotazioniSpente            pubblica anche se nel gestionale le prenotazioni online o i pagamenti veri sono spenti:
#                                  senza, e' un motivo di ritorno indietro (nessuno potrebbe prenotare online)
#   -Versione <id>                 (pubblicando) ultima versione con RentHub, se lo script non la conosce gia'
# PRIMA di un ritorno chiesto a mano: nel gestionale spegnere le prenotazioni online e aspettare circa 15 minuti. Chi sta
# pagando tornerebbe sul sito di prima, che non ha la pagina di esito. Il ritorno automatico dopo una pubblicazione andata
# male parte invece subito.
# Destinazione FISSA: lo stesso Worker del sito di prima (werent-fleet-manager) con gli stessi indirizzi (www e senza www):
# niente DNS da cambiare. Gestionale, anteprima e altri sottodomini non si toccano.
# Cosa cambia nella configurazione pubblicata: SITE_URL, WERENT_API_URL, ANTEPRIMA=0, log delle richieste SPENTI (gli
# indirizzi contengono codici personali, ?t= e ?h=). I segreti gia' sul Worker restano (la pubblicazione non li tocca).
# Testi legali del sito: se in src/lib/sito/approvazioni.ts non sono tutti approvati NON si pubblica. Li approva solo il
# responsabile; nessuna opzione salta questo fermo. Con -Prova il resto si controlla lo stesso e l'esito finale e' 1.
# Prima del deploy: il segreto WERENT_API_KEY deve esserci (si legge solo il NOME; lo mette il responsabile con
# deploy\imposta-segreto-produzione.ps1) e il gestionale deve rispondere. Dopo: scripts/prova-produzione.mjs sul sito vero.
# Il ritorno indietro riporta codice, file e variabili; NON i log, che restano spenti.
# Esito: 0 pubblicato e provato (o prova / ritorno riusciti); 1 fermo prima di toccare il sito; 2 deploy non riuscito;
# 3 prove fallite e TORNATO INDIETRO (STOP); 4 prove fallite e ritorno non riuscito (URGENTE). Dopo un esito 4 non si
# pubblica piu' finche' un -TornaIndietro non riesce (segno in deploy\fermo-produzione.log).
# LAVORO STACCATO (revisione finale del 16/12/2026): il comando di sempre non fa il lavoro da se', lo avvia in un processo
# fuori dal proprio albero (Win32_Process.Create), che scrive tutto in deploy\lavoro-produzione-<data e ora>.log e finisce
# con la riga "ESITO <codice>". Chi ha lanciato mostra quel registro man mano ed esce con lo stesso codice; se viene chiuso
# (su questo PC un comando lanciato da Claude puo' essere chiuso dopo 10 minuti), il lavoro va avanti fino in fondo,
# ritorno indietro compreso. Mai due lavori insieme: deploy\lavoro-produzione-in-corso.log tiene il numero del processo;
# se c'e' gia' un lavoro vivo, il comando segue il suo registro invece di partire da capo. Lavoro morto senza ESITO: se
# aveva gia' toccato il sito, esito 4 e il comando del ritorno; altrimenti esito 1. -Lavoro e -RegistroLavoro sono
# interni: li mette solo questo script.
param(
  [switch]$Prova,
  [switch]$TornaIndietro,
  [switch]$SitoVecchio,
  [string]$Versione = "",
  [switch]$PrenotazioniSpente,
  [switch]$Lavoro,
  [string]$RegistroLavoro = ""
)
$ErrorActionPreference = "Stop"
$Scadenza = [DateTimeOffset]::Parse("2027-01-31T23:59:00+01:00")
$Nome = "werent-fleet-manager"
$Sito = "https://www.werentsrl.com"
$Gestionale = "https://gestionale.werentsrl.com"
$VersioneMinima = [version]"1.0.272"  # versione del gestionale che apre il sito nuovo (revisione del 16/12/2026)
$FormaId = '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
Set-Location (Split-Path -Parent $PSScriptRoot)
$Registro = Join-Path (Get-Location) "deploy\rilasci-sito.log"
# Versioni a cui tornare (fuori da git come i .log): {"precedente": id, "vecchio": id}.
$Ritorno = Join-Path (Get-Location) "deploy\ritorno-produzione.log"
# C'e' dopo un esito 4: online potrebbe esserci una versione rotta.
$Fermo = Join-Path (Get-Location) "deploy\fermo-produzione.log"
$Blocco = Join-Path (Get-Location) "deploy\lavoro-produzione-in-corso.log"
$ComandoRitorno = "powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-produzione.ps1 -TornaIndietro"
$Avviso = "PRIMA del ritorno: spegnere le prenotazioni online nel gestionale e aspettare circa 15 minuti (chi sta pagando troverebbe il sito di prima, senza pagina di esito)."

function Annota([string]$riga) {
  $r = "$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')  $riga"
  # (revisione del 16/12/2026, R1) Scrivere il registro non deve mai far fallire niente: un file tenuto aperto da un altro
  # programma farebbe scattare la trap e riportare indietro una pubblicazione riuscita.
  try { [IO.File]::AppendAllText($Registro, "$r`r`n", [Text.UTF8Encoding]::new($false)) } catch { Write-Host "  (registro $Registro non scrivibile: $($_.Exception.Message))" }
  Write-Host $r
}
# Esito deciso: da qui nessun errore lo cambia (la trap vede $script:InUscita e ripete solo l'esito).
$script:InUscita = $null
function Esci([int]$codice, [string]$motivo) {
  $script:InUscita = $codice
  if ($codice -eq 4) {
    try { [IO.File]::WriteAllText($Fermo, "$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')  $motivo", [Text.UTF8Encoding]::new($false)) }
    catch { Write-Host "ATTENZIONE: segno di fermo $Fermo non scritto ($($_.Exception.Message)): non pubblicare prima di un -TornaIndietro riuscito." -ForegroundColor Red }
  }
  Annota "ESITO $codice : $motivo"
  Write-Host "ESITO $codice : $motivo" -ForegroundColor $(if ($codice -eq 0) { "Green" } else { "Red" })
  if ($Lavoro) {
    # Il blocco si toglie solo se e' ancora quello di questo lavoro; poi l'ultima riga del registro, che legge chi ha lanciato.
    try {
      $b = LeggiBloccoGrezzo
      if ($b -and "$($b.registro)" -eq $RegistroLavoro) { Remove-Item -Force -ErrorAction SilentlyContinue $Blocco }
    } catch { }
    Write-Host "ESITO $codice"
  }
  exit $codice
}
function GitOk([string[]]$a) {
  $ErrorActionPreference = "Continue"
  $o = & git @a 2>$null
  if ($LASTEXITCODE -ne 0) { Esci 1 "git $($a -join ' ') non e' riuscito." }
  return (@($o) | Where-Object { $_ }) -join "`n"
}
function Passo([string]$nome, [string]$comando, [int]$righe = 8) {
  Write-Host "$(Get-Date -Format HH:mm:ss)  $nome..." -ForegroundColor Cyan
  $ErrorActionPreference = "Continue"
  $out = & cmd /c "$comando 2>&1"
  $rc = $LASTEXITCODE
  $out | Select-Object -Last $righe | ForEach-Object { Write-Host "  $_" }
  return @{ rc = $rc; out = ($out -join "`n") }
}
function Stato([string]$url, [bool]$segui) {
  try {
    $req = [Net.HttpWebRequest]::Create($url)
    $req.AllowAutoRedirect = $segui; $req.Timeout = 30000; $req.Headers.Add("Cache-Control", "no-cache")
    $r = $req.GetResponse(); $c = [int]$r.StatusCode; $r.Close(); return $c
  } catch {
    $e = $_.Exception
    while ($e -and -not ($e -is [Net.WebException])) { $e = $e.InnerException }
    if ($e -and $e.Response) { return [int]$e.Response.StatusCode }
    return 0
  }
}
function VersioneOnline {
  for ($i = 1; $i -le 3; $i++) {
    if ($i -gt 1) { Start-Sleep -Seconds 5 }
    $r = Passo "versione online" "npx wrangler deployments status --name $Nome --json" 0
    if ($r.rc -ne 0) { continue }
    try {
      $d = $r.out.Substring($r.out.IndexOf("{")) | ConvertFrom-Json
      $id = "$((@($d.versions) | Sort-Object { [double]$_.percentage } -Descending | Select-Object -First 1).version_id)"
      if ($id -match $FormaId) { return $id }
    } catch { }
  }
  return $null
}
function LeggiRitorno {
  if (-not (Test-Path $Ritorno)) { return $null }
  try { return ([IO.File]::ReadAllText($Ritorno) | ConvertFrom-Json) } catch { return $null }
}
# Home e prenotazione rispondono, seguendo i rimandi: vale per i due siti.
function SitoRisponde { return ((Stato "$Sito/" $true) -eq 200 -and (Stato "$Sito/prenota" $true) -eq 200) }
# Torna alla versione data e controlla che il sito risponda; fino a 3 tentativi.
function Torna([string]$id) {
  for ($t = 1; $t -le 3; $t++) {
    $rb = Passo "ritorno alla versione $id (tentativo $t di 3)" "npx wrangler rollback $id --name $Nome --message `"ritorno indietro del sito`" --yes"
    for ($i = 1; $i -le 3; $i++) {
      Start-Sleep -Seconds 10
      # Si guarda che cosa c'e' online anche se il comando ha dato errore: puo' essere riuscito lo stesso.
      if ((VersioneOnline) -eq $id -and (SitoRisponde)) { return $true }
      if ($rb.rc -ne 0) { break }
    }
  }
  return $false
}

# ---------------------------------------------------------------- lavoro staccato (chi lancia avvia e segue)
# Blocco: {processi: [{pid, inizio}], registro, modo, firma, commit, partito}. "processi" sono chi lancia (finche' non parte
# il lavoro), il cmd del lavoro e il powershell del lavoro; "inizio" e' StartTime.Ticks. Vale se uno di loro e' vivo, o se
# il blocco ha meno di $AvvioSecondi secondi (il lavoro sta partendo e non si e' ancora scritto). "firma" sono le opzioni
# del comando: si segue solo un lavoro con la stessa firma (revisione del 16/12/2026).
$AvvioSecondi = 20
$LavoroMassimoMinuti = 45
function LeggiBloccoGrezzo {
  # Appena creato il file puo' essere ancora vuoto: si riprova per qualche secondo prima di dirlo illeggibile.
  for ($i = 0; $i -lt 10; $i++) {
    if (-not (Test-Path $Blocco)) { return $null }
    try {
      $t = [IO.File]::ReadAllText($Blocco)
      if ($t.Trim()) { return ($t | ConvertFrom-Json) }
    } catch { }
    $f = Get-Item $Blocco -ErrorAction SilentlyContinue
    if (-not $f -or ((Get-Date) - $f.LastWriteTime).TotalSeconds -gt 10) { return $null }
    Start-Sleep -Milliseconds 500
  }
  return $null
}
# Un processo conta solo se ha lo stesso numero, la stessa ora d'avvio (un numero si ricicla) ed e' cmd o powershell.
# Se non si riesce a leggerlo, non e' dei nostri.
function ProcessoVivo($x) {
  try {
    $p = Get-Process -Id ([int]$x.pid) -ErrorAction SilentlyContinue
    if (-not $p -or @("cmd", "powershell", "pwsh") -notcontains $p.ProcessName.ToLower()) { return $false }
    return ($p.StartTime.Ticks -eq [long]$x.inizio)
  } catch { return $false }
}
function Vivo($b) {
  if (-not $b) { return $false }
  foreach ($x in @($b.processi)) { if ($x -and (ProcessoVivo $x)) { return $true } }
  # Processi aggiunti dopo (il lavoro si scrive da solo all'avvio) e avvio in corso.
  $ora = LeggiBloccoGrezzo
  if ($ora -and "$($ora.registro)" -eq "$($b.registro)") {
    foreach ($x in @($ora.processi)) { if ($x -and (ProcessoVivo $x)) { return $true } }
    $f = Get-Item $Blocco -ErrorAction SilentlyContinue
    if ($f -and ((Get-Date) - $f.LastWriteTime).TotalSeconds -lt $AvvioSecondi) { return $true }
  }
  return $false
}
function BloccoValido { $b = LeggiBloccoGrezzo; if (Vivo $b) { return $b }; return $null }
function ScriviBlocco($dati) { [IO.File]::WriteAllText($Blocco, ($dati | ConvertTo-Json -Compress -Depth 5), [Text.UTF8Encoding]::new($false)) }
# (16/12/2026, dopo la prima -Prova vera) Il processo creato con Win32_Process.Create ha l'ambiente dell'utente, non quello
# di chi lancia: mancavano node e npm. Al lavoro si passa l'ambiente di chi lancia, come elenco "NOME=valore" che resta
# solo in memoria (mai stampato, ne' su file, ne' nella riga di comando). Si saltano le variabili che iniziano con "=" (le
# cartelle per unita' di cmd); i doppioni che differiscono solo per maiuscole (Path e PATH da Git Bash) diventano uno solo,
# con le cartelle di tutti senza ripetizioni; le cartelle di sistema mancanti o in forma Unix (/tmp) prendono il valore di
# Windows; PSModulePath e' quello di Windows PowerShell (quello di PowerShell 7 rompe i moduli del 5.1).
# Ordine del Path (revisione del 16/12/2026, N2): prima la variabile che si chiama esattamente Path, poi le altre.
# Cartella di node (N1): con fnm node sta in un collegamento della sessione (fnm_multishells) che puo' sparire a meta'
# lavoro; si mette in testa la cartella VERA e si tolgono i collegamenti che contengono node.
function CartellaVeraDiNode([string]$programma) {
  # Il percorso vero dell'eseguibile, chiesto a node stesso; vuoto se non risponde.
  $ErrorActionPreference = "Continue"
  $vero = ""
  try { $vero = "$(& $programma -p "require('fs').realpathSync(process.execPath)" 2>$null)".Trim() } catch { $vero = "" }
  return $vero
}
function AmbienteDiChiLancia([string]$cartellaNode = "", $tutte = $null) {
  # $tutte si passa solo nelle prove (una tabella con Path e PATH insieme, come da Git Bash).
  if ($null -eq $tutte) { $tutte = [Environment]::GetEnvironmentVariables([EnvironmentVariableTarget]::Process) }
  $nomi = [ordered]@{}
  $valori = @{}
  $cartellePath = New-Object System.Collections.Generic.List[string]
  $chiaviPath = @(@($tutte.Keys) | Where-Object { "$_".ToUpperInvariant() -eq "PATH" } | Sort-Object { if ("$_" -ceq "Path") { 0 } else { 1 } }, { "$_" })
  foreach ($k in $chiaviPath) {
    foreach ($c in ("$($tutte[$k])" -split ";")) {
      $c = $c.Trim()
      if ($c -and -not ($cartellePath | Where-Object { $_ -ieq $c })) { $cartellePath.Add($c) }
    }
  }
  if ($cartellaNode) {
    foreach ($c in @($cartellePath)) {
      $collegamento = $false
      # Le cartelle di rete (\\...) non si interrogano: possono bloccarsi a lungo e non sono collegamenti di fnm.
      if ($c.StartsWith("\\")) { continue }
      try { $collegamento = (Test-Path (Join-Path $c "node.exe")) -and ((Get-Item $c -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) } catch { }
      if ($collegamento -or $c.TrimEnd("\") -ieq $cartellaNode.TrimEnd("\")) { [void]$cartellePath.Remove($c) }
    }
    $cartellePath.Insert(0, $cartellaNode)
  }
  foreach ($k in @($tutte.Keys)) {
    $nome = "$k"
    if (-not $nome -or $nome.StartsWith("=")) { continue }
    $chiave = $nome.ToUpperInvariant()
    if ($chiave -eq "PATH") { continue }
    if ($nomi.Contains($chiave)) { continue }
    $nomi[$chiave] = $nome
    $valori[$chiave] = "$($tutte[$k])"
  }
  $windows = [Environment]::GetFolderPath("Windows")
  $temp = [IO.Path]::GetTempPath().TrimEnd("\")
  $sistema = [ordered]@{
    SYSTEMROOT = @("SystemRoot", $windows); WINDIR = @("windir", $windows); COMSPEC = @("ComSpec", (Join-Path $windows "System32\cmd.exe"))
    USERPROFILE = @("USERPROFILE", [Environment]::GetFolderPath("UserProfile")); APPDATA = @("APPDATA", [Environment]::GetFolderPath("ApplicationData"))
    LOCALAPPDATA = @("LOCALAPPDATA", [Environment]::GetFolderPath("LocalApplicationData")); TEMP = @("TEMP", $temp); TMP = @("TMP", $temp)
  }
  foreach ($chiave in $sistema.Keys) {
    if ("$($valori[$chiave])" -notmatch '^([A-Za-z]:\\|\\\\)') {
      if (-not $nomi.Contains($chiave)) { $nomi[$chiave] = $sistema[$chiave][0] }
      $valori[$chiave] = $sistema[$chiave][1]
    }
  }
  $moduli = [Environment]::GetEnvironmentVariable("PSModulePath", "Machine")
  if ($moduli) { if (-not $nomi.Contains("PSMODULEPATH")) { $nomi["PSMODULEPATH"] = "PSModulePath" }; $valori["PSMODULEPATH"] = $moduli }
  else { $nomi.Remove("PSMODULEPATH"); $valori.Remove("PSMODULEPATH") }
  foreach ($c in @((Join-Path $windows "System32"), (Join-Path $windows "System32\WindowsPowerShell\v1.0"))) {
    if (-not ($cartellePath | Where-Object { $_.TrimEnd("\") -ieq $c })) { $cartellePath.Add($c) }
  }
  $righe = New-Object System.Collections.Generic.List[string]
  $righe.Add("Path=$($cartellePath -join ';')")
  foreach ($chiave in $nomi.Keys) { $righe.Add("$($nomi[$chiave])=$($valori[$chiave])") }
  return [string[]]$righe.ToArray()
}
function Processo([int]$id) { return [pscustomobject]@{ pid = $id; inizio = (Get-Process -Id $id).StartTime.Ticks } }
function Tipo([string]$modo) { switch ($modo) { "prova" { "prova (-Prova)" } "ritorno" { "ritorno indietro" } default { "pubblicazione" } } }
function Partito($b) { try { return ([datetime][long]$b.partito).ToString("dd/MM/yyyy HH:mm:ss") } catch { return "(ora non letta)" } }
function DaMinuti($b) { try { return ((Get-Date) - [datetime][long]$b.partito).TotalMinutes } catch { return 0 } }
# Mostra il registro del lavoro man mano; torna il codice della riga "ESITO <n>", o $null se il lavoro e' morto senza.
function Segui($b) {
  $codifica = [Text.Encoding]::GetEncoding([Globalization.CultureInfo]::CurrentCulture.TextInfo.OEMCodePage)
  $pos = 0; $resto = ""; $avvisato = $false
  while ($true) {
    $vivo = Vivo $b
    $nuovo = ""
    if (Test-Path $b.registro) {
      $fs = [IO.File]::Open($b.registro, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete)
      try {
        [void]$fs.Seek($pos, [IO.SeekOrigin]::Begin)
        $buf = New-Object byte[] ($fs.Length - $pos)
        $letti = $fs.Read($buf, 0, $buf.Length)
        $pos += $letti
        $nuovo = $codifica.GetString($buf, 0, $letti)
      } finally { $fs.Dispose() }
    }
    $righe = ($resto + $nuovo) -split "`n"
    $resto = $righe[-1]
    $complete = @($righe | Select-Object -SkipLast 1)
    if (-not $vivo -and $resto) { $complete += $resto; $resto = "" }
    foreach ($riga in $complete) {
      $riga = $riga.TrimEnd("`r")
      Write-Host $riga
      if ($riga -match '^ESITO (\d+)\s*$') { return [int]$Matches[1] }
    }
    if (-not $vivo) { return $null }
    if (-not $avvisato -and (DaMinuti $b) -gt $LavoroMassimoMinuti) {
      $avvisato = $true
      Write-Host "ATTENZIONE: il lavoro e' partito alle $(Partito $b) e dura da piu' di $LavoroMassimoMinuti minuti: potrebbe essere bloccato. Registro: $($b.registro). Se non va avanti, chiudere i processi $(@($b.processi | ForEach-Object { $_.pid }) -join ', ') e, se nel registro c'e' gia' il deploy, lanciare subito: $ComandoRitorno" -ForegroundColor Red
    }
    Start-Sleep -Milliseconds 500
  }
}
function Spiega([string]$modo, [int]$codice) {
  $urgente = "NON e' riuscito a tornare indietro: lanciare subito $ComandoRitorno"
  switch ($modo) {
    "prova" { return $(if ($codice -eq 0) { "Prova riuscita: niente pubblicato, online c'e' ancora il sito vecchio." } else { "Prova non riuscita: niente pubblicato, online c'e' ancora il sito vecchio." }) }
    "ritorno" { return $(switch ($codice) { 0 { "Ritorno riuscito: online c'e' la versione scelta." } 4 { $urgente } default { "Ritorno non fatto: online non e' cambiato niente." } }) }
    default { return $(switch ($codice) { 0 { "Pubblicato e provato: online c'e' il sito nuovo." } 3 { "Tornato da solo al sito vecchio: la versione nuova non andava, online c'e' quella di prima." } 4 { $urgente } default { "Online c'e' ancora il sito vecchio: non e' cambiato niente." } }) }
  }
}
# Un lavoro diverso da quello chiesto non si segue: il comando NON e' stato eseguito.
function NonEseguito($b) {
  $lungo = if ((DaMinuti $b) -gt $LavoroMassimoMinuti) { " ATTENZIONE: dura da piu' di $LavoroMassimoMinuti minuti, potrebbe essere bloccato." } else { "" }
  Write-Host "ESITO 1 : il tuo comando NON e' stato eseguito: e' in corso un altro lavoro, $(Tipo $b.modo)$(if ($b.firma) { " con $($b.firma)" }), partito alle $(Partito $b), registro $($b.registro). Aspetta la riga ESITO in quel registro e rilancia.$lungo" -ForegroundColor Red
  Write-Host "commit: $($b.commit)"
  exit 1
}

if (-not $Lavoro) {
  $modo = if ($TornaIndietro) { "ritorno" } elseif ($Prova) { "prova" } else { "pubblica" }
  # La versione si controlla PRIMA di metterla nella riga di comando del lavoro.
  if ($Versione -and $Versione -notmatch $FormaId) {
    Write-Host "ESITO 1 : -Versione '$Versione' non ha la forma di un ID di versione (ID in deploy\rilasci-sito.log). Niente toccato." -ForegroundColor Red
    exit 1
  }
  $parti = @()
  foreach ($k in @("Prova", "TornaIndietro", "SitoVecchio", "PrenotazioniSpente")) { if ((Get-Variable $k -ValueOnly)) { $parti += "-$k" } }
  if ($Versione) { $parti += "-Versione $Versione" }
  $firma = $parti -join " "
  $b = BloccoValido
  if (-not $b) {
    $ErrorActionPreference = "Continue"
    # Senza git (possibile nel -TornaIndietro, N3) il commit resta vuoto e il lavoro parte lo stesso.
    $commitPieno = ""
    try { $commitPieno = "$(& git rev-parse HEAD 2>$null)".Trim() } catch { $commitPieno = "" }
    $ErrorActionPreference = "Stop"
    $registroNuovo = Join-Path (Get-Location) "deploy\lavoro-produzione-$(Get-Date -Format 'yyyyMMdd-HHmmss-fff').log"
    # Il blocco si prende PRIMA di avviare (CreateNew: uno solo ci riesce). Quello morto si toglie solo se, riletto subito
    # prima, e' ancora identico e ancora morto.
    $preso = $false
    for ($t = 0; $t -lt 5 -and -not $preso -and -not $b; $t++) {
      $b = BloccoValido
      if ($b) { break }
      if (Test-Path $Blocco) {
        $vecchio = $null; $riletto = $null
        try { $vecchio = [IO.File]::ReadAllText($Blocco) } catch { }
        try { $riletto = [IO.File]::ReadAllText($Blocco) } catch { }
        if ($null -ne $vecchio -and $vecchio -eq $riletto -and -not (BloccoValido)) { Remove-Item -Force -ErrorAction SilentlyContinue $Blocco }
      }
      try {
        $fs = [IO.File]::Open($Blocco, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
        $dati = [pscustomobject]@{ processi = @(Processo $PID); registro = $registroNuovo; modo = $modo; firma = $firma; commit = $commitPieno; partito = (Get-Date).Ticks }
        $testo = [Text.UTF8Encoding]::new($false).GetBytes(($dati | ConvertTo-Json -Compress -Depth 5))
        $fs.Write($testo, 0, $testo.Length); $fs.Dispose()
        $preso = $true
      } catch { Start-Sleep -Milliseconds (200 + (Get-Random -Maximum 400)) }
    }
    # (revisione di c1485db) Nel ritorno indietro online c'e' il sito nuovo, forse guasto: il messaggio non deve rassicurare.
    $rimasto = if ($TornaIndietro) { "Il ritorno indietro NON e' stato fatto: online non e' cambiato niente." } else { "Niente toccato. Online c'e' ancora il sito vecchio." }
    if (-not $b -and -not $preso) {
      Write-Host "ESITO 1 : non riesco a prendere il blocco $Blocco. $rimasto" -ForegroundColor Red
      exit 1
    }
    if ($preso) {
      $riga = "cmd.exe /d /s /c `"powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$PSCommandPath`" $firma -Lavoro -RegistroLavoro `"$registroNuovo`" > `"$registroNuovo`" 2>&1`""
      # Cartella VERA di node (N1), chiesta a node stesso; npm.cmd e npx.cmd devono stare li' accanto.
      $cartellaNode = ""
      $vero = CartellaVeraDiNode "node"
      # (16/12/2026, revisione di 122e2dc) Dopo un riavvio una sessione puo' non avere node nel PATH (fnm lo aggiunge solo
      # dal profilo): si ripiega sulla copia stabile di fnm, aliases\default sotto FNM_DIR o %APPDATA%\fnm.
      $cercate = @()
      if (-not $vero) {
        foreach ($radice in @($env:FNM_DIR, $(if ($env:APPDATA) { Join-Path $env:APPDATA "fnm" }))) {
          if (-not $radice) { continue }
          $copia = Join-Path $radice "aliases\default\node.exe"
          $cercate += $copia
          if (Test-Path $copia) { $vero = CartellaVeraDiNode $copia; if ($vero) { break } }
        }
        if (-not $vero) {
          Remove-Item -Force -ErrorAction SilentlyContinue $Blocco
          Write-Host "ESITO 1 : node non risponde e non c'e' nemmeno la copia di fnm ($($cercate -join ', ')). Cosa fare: aprire una finestra di PowerShell nuova, controllare che 'node --version' risponda (altrimenti 'fnm default' con la versione installata) e rilanciare lo stesso comando. $rimasto" -ForegroundColor Red
          exit 1
        }
        Write-Host "Il programma node non era nel PATH di questa finestra: uso la copia di fnm in $(Split-Path -Parent $vero) (versione $(& $vero --version 2>$null))" -ForegroundColor Yellow
      }
      # Un node che risponde ma non dice una cartella esistente: si va avanti, decide il controllo dei programmi nel lavoro.
      if ($vero -and (Test-Path $vero)) {
        # Anche i passi di chi lancia usano da qui la cartella vera.
        $env:Path = "$(Split-Path -Parent $vero);$env:Path"
        $cartellaNode = Split-Path -Parent $vero
        $accanto = if ($TornaIndietro) { @("npx.cmd") } else { @("npm.cmd", "npx.cmd") }
        $senza = $accanto | Where-Object { -not (Test-Path (Join-Path $cartellaNode $_)) }
        if ($senza) {
          Remove-Item -Force -ErrorAction SilentlyContinue $Blocco
          Write-Host "ESITO 1 : nella cartella di node ($cartellaNode) mancano $($senza -join ' e '): il lavoro non partirebbe sicuro. $rimasto" -ForegroundColor Red
          exit 1
        }
      }
      $avvio = New-CimInstance -CimClass (Get-CimClass -ClassName Win32_ProcessStartup) -Property @{ ShowWindow = [uint16]0; EnvironmentVariables = (AmbienteDiChiLancia $cartellaNode) } -ClientOnly
      $c = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $riga; CurrentDirectory = (Get-Location).Path; ProcessStartupInformation = $avvio }
      $p = if ($c.ReturnValue -eq 0) { try { Processo ([int]$c.ProcessId) } catch { $null } } else { $null }
      if (-not $p) {
        Remove-Item -Force -ErrorAction SilentlyContinue $Blocco
        Write-Host "ESITO 1 : il lavoro non e' partito (codice $($c.ReturnValue)). $rimasto" -ForegroundColor Red
        exit 1
      }
      # Da qui il blocco e' del lavoro: il suo cmd al posto di chi lancia (che, chiuso, non deve far cadere il blocco, e
      # vivo non deve tenerlo in piedi per se' stesso mentre segue). Il powershell del lavoro si aggiunge da solo.
      $b = LeggiBloccoGrezzo
      if (-not $b -or "$($b.registro)" -ne $registroNuovo) { $b = $dati }
      $b.processi = @(@(@($b.processi) | Where-Object { [int]$_.pid -ne $PID }) + $p)
      ScriviBlocco $b
    }
  }
  if ("$($b.firma)" -ne $firma) { NonEseguito $b }
  if ($b.registro -ne $registroNuovo) { Write-Host "C'e' gia' lo stesso lavoro in corso (partito alle $(Partito $b)): seguo quello invece di partire da capo." -ForegroundColor Yellow }
  Write-Host "commit: $($b.commit)"
  Write-Host "registro del lavoro: $($b.registro)"
  Write-Host "Se questa finestra si chiude il lavoro continua: rilanciando lo stesso comando si torna a seguirlo."
  $codice = Segui $b
  if ($null -eq $codice) {
    $letto = if (Test-Path $b.registro) { [IO.File]::ReadAllText($b.registro) } else { "" }
    $toccato = $b.modo -eq "ritorno" -or $letto -match "deploy su Cloudflare|ritorno alla versione"
    $ultimo = LeggiBloccoGrezzo
    if ($ultimo -and "$($ultimo.registro)" -eq "$($b.registro)") { Remove-Item -Force -ErrorAction SilentlyContinue $Blocco }
    if ($toccato) {
      $codice = 4
      $motivo = "il lavoro si e' fermato SENZA ESITO dopo aver toccato il sito: online potrebbe esserci una versione non provata."
      [IO.File]::WriteAllText($Fermo, "$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')  $motivo", [Text.UTF8Encoding]::new($false))
      Annota "ESITO 4 : $motivo"
      Write-Host "ESITO 4 : $motivo" -ForegroundColor Red
      Write-Host "Lanciare subito: $ComandoRitorno" -ForegroundColor Red
    } else {
      $codice = 1
      Annota "ESITO 1 : il lavoro si e' fermato senza esito prima di toccare il sito."
      Write-Host "ESITO 1 : il lavoro si e' fermato senza esito prima di toccare il sito. Si puo' rilanciare." -ForegroundColor Red
    }
  }
  Write-Host (Spiega $b.modo $codice) -ForegroundColor $(if ($codice -eq 0) { "Green" } else { "Red" })
  Write-Host "commit: $($b.commit)"
  exit $codice
}

# ---------------------------------------------------------------- il lavoro
# Si scrive nel blocco (il suo powershell), cosi' il blocco vale anche se chi lancia e il cmd spariscono.
$b = LeggiBloccoGrezzo
if ($b -and "$($b.registro)" -eq $RegistroLavoro) {
  $b.processi = @(@($b.processi) + (Processo $PID))
  ScriviBlocco $b
}
# (revisione del 16/12/2026, M2) Qualunque errore imprevisto: prima del deploy si esce con 1; dopo l'inizio del deploy (o
# di un ritorno) si prova a tornare alla versione di prima, poi 3 o 4 (4 lascia il segno di fermo).
$DeployIniziato = $false
$prima = $null
trap {
  $errore = "$_"
  # Vale per tutto lo script: per chi lancia si dice solo che cosa fare (il lavoro, se e' partito, va avanti da solo).
  if (-not $Lavoro) {
    Write-Host "ESITO 1 : errore di chi lancia ($errore). Se il lavoro era gia' partito continua da solo: rilancia lo stesso comando per seguirlo." -ForegroundColor Red
    exit 1
  }
  # Esito gia' deciso (un errore durante l'uscita): si ripete quello, senza ritorni indietro ne' esiti diversi.
  if ($null -ne $script:InUscita) {
    Write-Host "  (errore dopo l'esito deciso, ignorato: $errore)"
    Write-Host "ESITO $($script:InUscita)"
    exit $script:InUscita
  }
  if (-not $DeployIniziato) { Esci 1 "errore imprevisto prima di toccare il sito ($errore). Niente pubblicato." }
  Annota "errore imprevisto dopo l'inizio del deploy: $errore"
  if (-not $TornaIndietro -and $prima -and (Torna $prima)) { Esci 3 "errore imprevisto ($errore): TORNATO INDIETRO alla versione $prima. STOP." }
  Esci 4 "URGENTE: errore imprevisto ($errore) dopo aver toccato il sito e ritorno non riuscito o non possibile. Rilanciare con -TornaIndietro."
}

# Prima di ogni altro passo: i programmi che servono rispondono nel lavoro (stampa solo la versione, mai l'ambiente).
# Il ritorno indietro usa solo node e npx.cmd (N3): git e npm non lo devono fermare.
$mancano = @()
$servono = if ($TornaIndietro) { @("node", "npx") } else { @("node", "npm", "npx", "git") }
foreach ($programma in $servono) {
  $ErrorActionPreference = "Continue"
  $risposta = & cmd /c "$programma --version 2>&1"
  $rcProgramma = $LASTEXITCODE
  $ErrorActionPreference = "Stop"
  if ($rcProgramma -ne 0) { $mancano += $programma } else { Write-Host "  ${programma}: $(@($risposta) | Select-Object -Last 1)" }
}
$daDove = (Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if ($daDove) { Write-Host "  node da: $(Split-Path -Parent $daDove)" }
if ($mancano) { Esci 1 "nel lavoro non rispondono: $($mancano -join ', ') (PATH del lavoro senza quei programmi). Niente toccato." }

# ---------------------------------------------------------------- ritorno indietro
# Funziona da qualunque ramo e anche dopo la scadenza: serve nelle emergenze.
if ($TornaIndietro) {
  $mete = LeggiRitorno
  $meta = if ($Versione) { $Versione } elseif ($SitoVecchio) { "$($mete.vecchio)" } else { "$($mete.precedente)" }
  if ($meta -notmatch $FormaId) { Esci 1 "non so a quale versione tornare: rilancia con -Versione <id> (ID in deploy\rilasci-sito.log)." }
  $ora = VersioneOnline
  if ($Prova) { Esci 0 "PROVA: online c'e' $(if ($ora) { $ora } else { '(non letta)' }); il ritorno porterebbe alla $meta. Niente toccato. $Avviso" }
  if ($ora -eq $meta -and (SitoRisponde)) {
    Remove-Item -Force -ErrorAction SilentlyContinue $Fermo
    Esci 0 "online c'e' gia' la versione ${meta} e risponde: niente da fare."
  }
  Write-Host $Avviso -ForegroundColor Yellow
  $DeployIniziato = $true
  Annota "ritorno indietro chiesto: da $ora a $meta"
  if (Torna $meta) {
    Remove-Item -Force -ErrorAction SilentlyContinue $Fermo
    Esci 0 "TORNATO alla versione $meta (prima c'era $ora); home e /prenota rispondono. Se non l'hai gia' fatto, spegni le prenotazioni online nel gestionale."
  }
  Esci 4 "URGENTE: ritorno alla $meta non riuscito o sito che non risponde. Rilanciare, oppure dal pannello di Cloudflare: Workers > $Nome > Deployments."
}

# ---------------------------------------------------------------- controlli e compilazione
if ([DateTimeOffset]::Now -ge $Scadenza) { Esci 1 "la pubblicazione automatica del sito e' scaduta il 31/01/2027." }
if (Test-Path $Fermo) {
  Esci 1 "FERMO: l'ultima volta il ritorno indietro non e' riuscito ($([IO.File]::ReadAllText($Fermo))). Prima deve riuscire un -TornaIndietro."
}
$ramo = GitOk @("rev-parse", "--abbrev-ref", "HEAD")
$ammessi = @("prenotazione-nativa", "main") + $(if ($Prova) { @("pubblicazione-produzione") } else { @() })
if ($ammessi -notcontains $ramo) { Esci 1 "sei sul ramo '$ramo': il sito nuovo si pubblica da prenotazione-nativa (o da main, dopo l'unione)." }
$sporchi = (GitOk @("diff", "--name-only", "HEAD")) + (GitOk @("diff", "--cached", "--name-only"))
if ($sporchi) { Esci 1 "ci sono modifiche non committate:`n$sporchi" }
$nuovi = GitOk @("ls-files", "--others", "--exclude-standard", "--", "src", "public")
if ($nuovi) { Esci 1 "file non committati in src o public (finirebbero nel sito):`n$nuovi" }
$commit = GitOk @("rev-parse", "HEAD")
Annota "inizio $(if ($Prova) { 'PROVA' } else { 'pubblicazione' }) del sito NUOVO, commit $commit"

$ap = Passo "testi approvati dal responsabile" "node scripts/controlla-approvazioni.mjs"
# Programma che non parte (cmd da' 9009, "non e' riconosciuto"): non e' un problema dei testi, e non lo si dice tale.
if ($ap.rc -eq 9009 -or $ap.out -match "riconosciuto come comando|not recognized as an internal") {
  Esci 1 "il programma node non risponde nel lavoro: il controllo dei testi non e' stato fatto (non e' un problema dei testi). Niente pubblicato."
}
$testiOk = $ap.rc -eq 0
$fermoTesti = "TESTI NON APPROVATI dal responsabile (src/lib/sito/approvazioni.ts): niente pubblicato.`n$($ap.out)"
if (-not $testiOk) { if ($Prova) { Annota "PROVA: $fermoTesti" } else { Esci 1 $fermoTesti } }

# Con node_modules collegata a un'altra cartella "npm ci" svuoterebbe quella: in prova si salta, per pubblicare ci si ferma.
$nm = Get-Item "node_modules" -Force -ErrorAction SilentlyContinue
if ($nm -and ($nm.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  if (-not $Prova) { Esci 1 "node_modules e' un collegamento a un'altra cartella: si pubblica da ..\werent-site." }
  Annota "PROVA: npm ci saltato (node_modules e' un collegamento)"
} else {
  $r = Passo "npm ci" "npm ci --no-audit --no-fund"
  if ($r.rc -ne 0) { Esci 1 "npm ci non riuscito: niente pubblicato." }
}
$r = Passo "controllo dei tipi" "npx tsc --noEmit -p tsconfig.json"
if ($r.rc -ne 0) { Esci 1 "controllo dei tipi non riuscito: niente pubblicato." }
$conf = ".output\server\wrangler.json"
if (Test-Path $conf) { Remove-Item -Force $conf }
$r = Passo "compilazione (sito nuovo, motore del gestionale)" "npm run build:produzione"
if ($r.rc -ne 0 -or -not (Test-Path $conf)) { Esci 1 "compilazione non riuscita: niente pubblicato." }
if (GitOk @("diff", "--name-only", "HEAD")) { Esci 1 "la compilazione ha cambiato file tracciati (contenuto): da committare prima. Niente pubblicato." }
GitOk @("checkout", "--", "src/routeTree.gen.ts") | Out-Null
$r = Passo "test" "npm test"
if ($r.rc -ne 0) { Esci 1 "test non riusciti: niente pubblicato." }

# Configurazione del sito vero: parte da quella generata e si ricontrolla dopo averla scritta.
$j = Get-Content $conf -Raw | ConvertFrom-Json
if (-not $j.vars) { $j | Add-Member -Force -NotePropertyName vars -NotePropertyValue ([pscustomobject]@{}) }
$j.vars | Add-Member -Force -NotePropertyName SITE_URL -NotePropertyValue $Sito
$j.vars | Add-Member -Force -NotePropertyName WERENT_API_URL -NotePropertyValue $Gestionale
# Scritta apposta a 0: con keep_vars una variabile messa a mano nel pannello resterebbe.
$j.vars | Add-Member -Force -NotePropertyName ANTEPRIMA -NotePropertyValue "0"
$j | Add-Member -Force -NotePropertyName observability -NotePropertyValue ([pscustomobject]@{ enabled = $false })
[IO.File]::WriteAllText((Resolve-Path $conf), ($j | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))
$c = Get-Content $conf -Raw | ConvertFrom-Json
$rotte = (@($c.routes) | ForEach-Object { "$($_.pattern)" } | Sort-Object) -join " "
if ($c.name -ne $Nome -or $c.main -ne "index.mjs" -or $rotte -ne "werentsrl.com/* www.werentsrl.com/*" -or $c.assets.binding -ne "ASSETS" -or
    $c.assets.run_worker_first -or $c.keep_vars -ne $true -or $c.vars.ANTEPRIMA -ne "0" -or $c.vars.SITE_URL -ne $Sito -or
    $c.vars.WERENT_API_URL -ne $Gestionale -or $c.observability.enabled -ne $false -or $c.vars.PSObject.Properties["WERENT_API_KEY"]) {
  Esci 1 "la configurazione non e' quella attesa per il sito vero: niente pubblicato."
}
Write-Host "  configurazione: $($c.name), $rotte, variabili $(@($c.vars.PSObject.Properties.Name) -join ', '), log spenti"
# Solo un'informazione per il riepilogo: spenta non ferma la pubblicazione (src/lib/sito/conversione-ads.ts).
$r = Passo "conversione Google Ads" "node scripts/conversione-ads.mjs" 1
$ads = if ($r.rc -eq 0 -and $r.out -match "conversione Ads: (.+)") { $Matches[1].Trim() } else { "non letta" }
Annota "conversione Ads: $ads"
# Identificativi pubblici (Analytics, Ads) uguali a quelli scritti nel repository: un file locale di variabili non deve
# cambiarli. Quel file non si apre: si guarda solo la compilazione (scripts/controlla-id-pubblici.mjs).
$r = Passo "identificativi pubblici di Google" "node scripts/controlla-id-pubblici.mjs .output" 2
if ($r.rc -ne 0) { Esci 1 "identificativi pubblici diversi da quelli del repository: niente pubblicato.`n$($r.out)" }
foreach ($p in @("prova-produzione", "prova-redirect", "prova-nonce")) {
  $r = Passo "prova sulla compilazione: $p" "node scripts/$p.mjs .output" 4
  if ($r.rc -ne 0) { Esci 1 "$p non riuscita: niente pubblicato.`n$($r.out)" }
}

# ---------------------------------------------------------------- prima del deploy (sola lettura)
$prima = VersioneOnline
if (-not $prima) { Esci 1 "non riesco a leggere la versione online (wrangler collegato?): senza, il ritorno indietro non e' sicuro. Niente pubblicato." }
Annota "versione online PRIMA: $prima"
$r = Passo "nomi dei segreti del Worker (mai i valori)" "npx wrangler secret list --name $Nome --format json" 0
$segreti = $null
if ($r.rc -eq 0) {
  # In Windows PowerShell un elenco JSON arriva come un solo oggetto: prima si legge, poi si prendono i nomi.
  try { $elenco = $r.out.Substring($r.out.IndexOf("[")) | ConvertFrom-Json; $segreti = @($elenco | ForEach-Object { $_.name }) } catch { }
}
if ($null -eq $segreti) { Esci 1 "non riesco a leggere i nomi dei segreti del Worker: niente pubblicato." }
Annota "segreti sul Worker (nomi): $(if ($segreti) { $segreti -join ', ' } else { '(nessuno)' })"
if ($segreti -notcontains "WERENT_API_KEY") {
  Esci 1 "GESTIONALE NON PRONTO: sul Worker manca il segreto WERENT_API_KEY. Lo mette il responsabile con deploy\imposta-segreto-produzione.ps1. Niente pubblicato."
}
$vg = $null
try { $vg = [version]"$((Invoke-RestMethod -Uri "$Gestionale/api/health" -TimeoutSec 30).version)" } catch { }
if (-not $vg) { Esci 1 "GESTIONALE NON PRONTO: $Gestionale/api/health non risponde o non dice la versione. Niente pubblicato." }
if ($vg -lt $VersioneMinima) { Esci 1 "GESTIONALE NON PRONTO: online c'e' la $vg, serve almeno la $VersioneMinima. Niente pubblicato." }
Annota "gestionale online: $vg"
# Sul sito di prima /prenota risponde 200 (RentHub); sul nuovo e' un 301. Ogni altra risposta non dice quale sito c'e'.
$sp = 0
for ($i = 1; $i -le 5; $i++) {
  if ($i -gt 1) { Start-Sleep -Seconds 5 }
  $sp = Stato "$Sito/prenota" $false
  if ($sp -eq 200 -or $sp -eq 301) { break }
}
if ($sp -ne 200 -and $sp -ne 301) { Esci 1 "$Sito/prenota risponde ${sp}: non so se online c'e' il sito di prima o quello nuovo. Niente pubblicato." }
$vecchioOnline = $sp -eq 200
$vecchio = if ($vecchioOnline) { $prima } elseif ($Versione) { $Versione } else { "$((LeggiRitorno).vecchio)" }
if ($vecchio -notmatch $FormaId) {
  Esci 1 "non so qual e' l'ultima versione con RentHub: rilancia aggiungendo -Versione <id> (ID in deploy\rilasci-sito.log). Niente pubblicato."
}
if ($Prova) {
  if (-not $testiOk) { Esci 1 "PROVA: tutto il resto e' a posto, ma $fermoTesti" }
  Esci 0 "PROVA riuscita: tutto pronto. Online ora: $prima ($(if ($vecchioOnline) { 'sito di prima, RentHub' } else { 'sito nuovo' })). Niente pubblicato. Chiave e interruttori del gestionale si verificano solo dopo la pubblicazione."
}

# ---------------------------------------------------------------- pubblicazione
[IO.File]::WriteAllText($Ritorno, (@{ precedente = $prima; vecchio = $vecchio } | ConvertTo-Json -Compress), [Text.UTF8Encoding]::new($false))
Annota "per tornare indietro: deploy\pubblica-produzione.ps1 -TornaIndietro (versione $prima; ultima con RentHub: $vecchio)"
$DeployIniziato = $true
$r = Passo "deploy su Cloudflare" "npx wrangler deploy --config .output/server/wrangler.json"
if ($r.rc -ne 0) {
  # Il comando puo' fallire dopo aver gia' messo online la versione (per esempio sugli indirizzi): si guarda cosa c'e'.
  $ora = VersioneOnline
  if ($ora -eq $prima) { Esci 2 "deploy non riuscito (codice $($r.rc)): online resta la versione $prima." }
  Annota "deploy non riuscito (codice $($r.rc)) e online risulta $(if ($ora) { $ora } else { '(non letta)' }): ritorno alla $prima"
  if (Torna $prima) { Esci 3 "deploy a meta': TORNATO INDIETRO alla $prima. STOP." }
  Esci 4 "URGENTE: deploy a meta' e ritorno alla $prima non riuscito. Rilanciare con -TornaIndietro."
}
$nuova = if ($r.out -match "Current Version ID:\s*([0-9a-f-]{36})") { $Matches[1] } else { "(non letta)" }
Annota "versione NUOVA: $nuova (commit $commit); precedente: $prima"

$comando = "node scripts/prova-produzione.mjs $Sito" + $(if ($PrenotazioniSpente) { " --prenotazioni-spente-ok" } else { "" })
# In tutto al massimo 5 minuti, poi si torna indietro.
$esito = @{ rc = 1; out = "prove mai finite" }
$fine = (Get-Date).AddMinutes(5)
for ($i = 1; $i -le 4; $i++) {
  Start-Sleep -Seconds 20
  $resta = [int]($fine - (Get-Date)).TotalSeconds
  if ($resta -lt 10) { break }
  $esito = Passo "prove sul sito vero (tentativo $i di 4)" "$comando --entro=$resta" 40
  if ($esito.rc -eq 0) { break }
}
if ($esito.rc -eq 0) {
  Esci 0 "sito NUOVO pubblicato e provato: versione $nuova (commit $commit), precedente $prima."
}
$causa = if ($esito.rc -eq 2) { "GESTIONALE NON PRONTO (il sito funziona, mancano chiave, prezzi o interruttori)" } else { "SITO ROTTO" }
Annota "prove fallite: $causa`n$($esito.out)"
if (Torna $prima) { Esci 3 "${causa}: TORNATO INDIETRO alla versione $prima (la nuova era $nuova). STOP." }
Esci 4 "URGENTE: $causa e il ritorno alla $prima non e' riuscito. Rilanciare con -TornaIndietro."
