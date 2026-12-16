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
param(
  [switch]$Prova,
  [switch]$TornaIndietro,
  [switch]$SitoVecchio,
  [string]$Versione = "",
  [switch]$PrenotazioniSpente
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
$Avviso = "PRIMA del ritorno: spegnere le prenotazioni online nel gestionale e aspettare circa 15 minuti (chi sta pagando troverebbe il sito di prima, senza pagina di esito)."

function Annota([string]$riga) {
  $r = "$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')  $riga"
  [IO.File]::AppendAllText($Registro, "$r`r`n", [Text.UTF8Encoding]::new($false))
  Write-Host $r
}
function Esci([int]$codice, [string]$motivo) {
  if ($codice -eq 4) { [IO.File]::WriteAllText($Fermo, "$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')  $motivo", [Text.UTF8Encoding]::new($false)) }
  Annota "ESITO $codice : $motivo"
  Write-Host "ESITO $codice : $motivo" -ForegroundColor $(if ($codice -eq 0) { "Green" } else { "Red" })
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
Annota "inizio $(if ($Prova) { 'PROVA' } else { 'pubblicazione' }) del sito NUOVO, commit $($commit.Substring(0, 7))"

$ap = Passo "testi approvati dal responsabile" "node scripts/controlla-approvazioni.mjs"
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
Annota "versione NUOVA: $nuova (commit $($commit.Substring(0, 7))); precedente: $prima"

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
  Esci 0 "sito NUOVO pubblicato e provato: versione $nuova (commit $($commit.Substring(0, 7))), precedente $prima."
}
$causa = if ($esito.rc -eq 2) { "GESTIONALE NON PRONTO (il sito funziona, mancano chiave, prezzi o interruttori)" } else { "SITO ROTTO" }
Annota "prove fallite: $causa`n$($esito.out)"
if (Torna $prima) { Esci 3 "${causa}: TORNATO INDIETRO alla versione $prima (la nuova era $nuova). STOP." }
Esci 4 "URGENTE: $causa e il ritorno alla $prima non e' riuscito. Rilanciare con -TornaIndietro."
