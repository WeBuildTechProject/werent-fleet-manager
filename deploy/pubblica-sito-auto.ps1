# Pubblicazione AUTOMATICA del sito www.werentsrl.com su Cloudflare (decisione del responsabile dell'11/12/2026,
# «fase di release a raffica», fino all'avvio operativo e non oltre il 31/01/2027). Uso, dalla cartella del gestionale:
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-sito-auto.ps1          (pubblica)
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-sito-auto.ps1 -Prova   (tutto tranne il deploy)
# Come oggi (decisione dell'11/12): ramo main, compilazione «provvisoria» (motore RentHub, npm run build:provisionale),
# deploy con wrangler (gia' collegato all'account sul PC). MAI da Lovable; nessun push su GitHub; mai letti .env,
# .dev.vars o chiavi (li usa solo la compilazione, come sempre).
# Controlli: ramo main, nessuna modifica ai file tracciati (i file non tracciati non contano), origin/main gia' contenuto
# nel main locale (niente lavori di Lovable persi). Poi npm ci, controllo dei tipi (tsc), compilazione, ID della versione
# online PRIMA, deploy, ID della versione NUOVA (annotati in deploy\rilasci-sito.log, fuori da git), prova della home e di
# /prenota. Se le prove falliscono: ritorno automatico alla versione di prima (wrangler rollback) e STOP.
# Esito: 0 pubblicato (o -Prova riuscita); 1 fermo prima del deploy (niente toccato); 2 deploy non riuscito;
# 3 prove fallite e TORNATO INDIETRO (STOP); 4 prove fallite e ritorno non riuscito (URGENTE).
param(
  [switch]$Prova,
  [string]$Sito = "https://www.werentsrl.com"
)
$ErrorActionPreference = "Stop"
$Scadenza = [DateTimeOffset]::Parse("2027-01-31T23:59:00+01:00")
Set-Location (Split-Path -Parent $PSScriptRoot)
$Registro = Join-Path (Get-Location) "deploy\rilasci-sito.log"

function Annota([string]$riga) {
  $r = "$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')  $riga"
  [IO.File]::AppendAllText($Registro, "$r`r`n", [Text.UTF8Encoding]::new($false))
  Write-Host $r
}
function Esci([int]$codice, [string]$motivo) {
  Annota "ESITO $codice : $motivo"
  $colore = if ($codice -eq 0) { "Green" } else { "Red" }
  Write-Host "ESITO $codice : $motivo" -ForegroundColor $colore
  exit $codice
}
function GitOk([string[]]$a) {
  $ErrorActionPreference = "Continue"
  $o = & git @a 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { Esci 1 "git $($a -join ' ') non e' riuscito: $o" }
  return ($o -join "`n")
}
function GitElenco([string[]]$a) {
  # Solo l'uscita normale (gli avvisi sui fine riga vanno sull'uscita degli errori).
  $ErrorActionPreference = "Continue"
  $o = & git @a 2>$null
  if ($LASTEXITCODE -ne 0) { Esci 1 "git $($a -join ' ') non e' riuscito." }
  return (@($o) | Where-Object { $_ }) -join "`n"
}
function Passo([string]$nome, [string]$comando) {
  Write-Host "$(Get-Date -Format HH:mm:ss)  $nome..." -ForegroundColor Cyan
  $ErrorActionPreference = "Continue"
  $out = & cmd /c "$comando 2>&1"
  $rc = $LASTEXITCODE
  $out | Select-Object -Last 8 | ForEach-Object { Write-Host "  $_" }
  return @{ rc = $rc; out = ($out -join "`n") }
}
function ProvaPagine {
  foreach ($p in @("/", "/prenota")) {
    $ok = $false
    for ($i = 1; $i -le 3 -and -not $ok; $i++) {
      try {
        $r = Invoke-WebRequest -Uri "$Sito$p" -UseBasicParsing -TimeoutSec 30 -Headers @{ "Cache-Control" = "no-cache" }
        if ($r.StatusCode -eq 200 -and $r.Content.Length -gt 500) { $ok = $true }
      } catch { }
      if (-not $ok) { Start-Sleep -Seconds 10 }
    }
    Write-Host "  $Sito$p : $(if ($ok) { 'risponde (200)' } else { 'NON risponde' })"
    if (-not $ok) { return $false }
  }
  return $true
}
function VersioneOnline {
  $r = Passo "versione online" "npx wrangler deployments status --json"
  if ($r.rc -ne 0) { return $null }
  try {
    $testo = $r.out.Substring($r.out.IndexOf("{"))
    $d = $testo | ConvertFrom-Json
    return (@($d.versions) | Sort-Object { [double]$_.percentage } -Descending | Select-Object -First 1).version_id
  } catch { return $null }
}

if ([DateTimeOffset]::Now -ge $Scadenza) { Esci 1 "la pubblicazione automatica del sito e' scaduta il 31/01/2027." }
$ramo = GitOk @("rev-parse", "--abbrev-ref", "HEAD")
# (16/12/2026) Questo script pubblica il sito di PRIMA (RentHub). Dove c'e' il sito nuovo si usa pubblica-produzione.ps1.
if (Test-Path "deploy\pubblica-produzione.ps1") { Esci 1 "qui c'e' il sito nuovo: si pubblica con deploy\pubblica-produzione.ps1. Niente pubblicato." }
if ($ramo -ne "main") { Esci 1 "sei sul ramo '$ramo': il sito si pubblica da main (decisione dell'11/12)." }
# Confronto del contenuto (non dello stato): la compilazione riscrive src/routeTree.gen.ts con altri fine riga.
$sporchi = (GitElenco @("diff", "--name-only", "HEAD")) + (GitElenco @("diff", "--cached", "--name-only"))
if ($sporchi) { Esci 1 "ci sono modifiche non committate:`n$sporchi" }
# (revisione dell'11/12) Un file nuovo non committato in src o public finirebbe nel sito pubblicato senza essere nel commit
# (per esempio i file «._*» del Mac): si toglie o si committa prima.
$nuovi = GitElenco @("ls-files", "--others", "--exclude-standard", "--", "src", "public")
if ($nuovi) { Esci 1 "file non committati in src o public (finirebbero nel sito):`n$nuovi" }
GitOk @("fetch", "origin") | Out-Null
$ErrorActionPreference = "Continue"
& git merge-base --is-ancestor origin/main HEAD
if ($LASTEXITCODE -ne 0) { Esci 1 "origin/main ha lavori (per esempio di Lovable) che non sono nel main locale: prima si allinea a mano." }
$ErrorActionPreference = "Stop"
$commit = GitOk @("rev-parse", "HEAD")
Annota "inizio $(if ($Prova) { 'PROVA' } else { 'pubblicazione' }) del sito, commit $($commit.Substring(0, 7))"

$r = Passo "npm ci" "npm ci --no-audit --no-fund"
if ($r.rc -ne 0) { Esci 1 "npm ci non riuscito: niente pubblicato." }
$r = Passo "controllo dei tipi" "npx tsc --noEmit -p tsconfig.json"
if ($r.rc -ne 0) { Esci 1 "controllo dei tipi non riuscito: niente pubblicato." }
$r = Passo "compilazione (provvisoria, motore RentHub)" "npm run build:provisionale"
if ($r.rc -ne 0 -or -not (Test-Path ".output\server\wrangler.json")) { Esci 1 "compilazione non riuscita: niente pubblicato." }
# Il file generato dalla compilazione torna com'e' nel commit (cambiano solo i fine riga); se cambiasse il contenuto, stop.
if (GitElenco @("diff", "--name-only", "HEAD")) { Esci 1 "la compilazione ha cambiato file tracciati (contenuto): da committare prima. Niente pubblicato." }
GitOk @("checkout", "--", "src/routeTree.gen.ts") | Out-Null
if ($Prova) {
  # Sola lettura: conferma che wrangler e' collegato e che il ritorno indietro avrebbe la versione di prima.
  $v = VersioneOnline
  if (-not $v) { Esci 1 "PROVA: non riesco a leggere la versione online con wrangler (collegato?)." }
  Annota "PROVA: versione online ora $v"
  if (-not (ProvaPagine)) { Esci 1 "PROVA: compilazione riuscita, ma il sito online non risponde ora (controllare)." }
  Esci 0 "PROVA riuscita: controlli, npm ci, tipi e compilazione a posto; il sito online risponde. Niente pubblicato."
}

$prima = VersioneOnline
if (-not $prima) { Esci 1 "non riesco a leggere la versione online (wrangler collegato?): senza, il ritorno indietro non e' sicuro. Niente pubblicato." }
Annota "versione online PRIMA: $prima (per tornare indietro: npx wrangler rollback $prima)"
$r = Passo "deploy su Cloudflare" "npx wrangler deploy --config .output/server/wrangler.json"
if ($r.rc -ne 0) { Esci 2 "deploy non riuscito (codice $($r.rc)): online resta la versione $prima." }
$nuova = if ($r.out -match "Current Version ID:\s*([0-9a-f-]{36})") { $Matches[1] } else { "(non letta)" }
Annota "versione NUOVA: $nuova (commit $($commit.Substring(0, 7))); precedente: $prima"

Start-Sleep -Seconds 15
if (ProvaPagine) { Esci 0 "sito pubblicato: versione $nuova (commit $($commit.Substring(0, 7))), precedente $prima; home e /prenota rispondono." }

Annota "prove fallite: ritorno automatico alla versione $prima"
$rb = Passo "ritorno indietro" "npx wrangler rollback $prima --message `"ritorno automatico: prove fallite`" --yes"
Start-Sleep -Seconds 15
if ($rb.rc -eq 0 -and (ProvaPagine)) { Esci 3 "home o /prenota non rispondevano con la versione ${nuova}: TORNATO INDIETRO alla $prima. STOP: niente altre pubblicazioni finche' non si capisce." }
Esci 4 "URGENTE: prove fallite e il ritorno alla $prima non e' riuscito o il sito non risponde ancora. Ritorno a mano: npx wrangler rollback $prima"
