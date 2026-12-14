# Pubblicazione AUTOMATICA dell'ANTEPRIMA del nuovo sito (decisione del responsabile del 14/12/2026, incarico 2).
# Uso, dalla cartella del gestionale:
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-anteprima-auto.ps1          (pubblica)
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-anteprima-auto.ps1 -Prova   (tutto tranne il deploy)
# Destinazione FISSA: Worker separato "werent-anteprima" sul solo indirizzo anteprima.werentsrl.com. Il sito vero
# (Worker werent-fleet-manager, www.werentsrl.com) non si tocca: passa al nuovo sito solo con il «via» del responsabile.
# Ramo prenotazione-nativa (dove si rifa' il sito), compilazione normale (motore del gestionale). La configurazione
# generata dalla compilazione viene riscritta: nome, un solo indirizzo, niente workers.dev ne' anteprime, ANTEPRIMA=1.
# Con ANTEPRIMA=1 il sito risponde solo a chi e' entrato con l'account del gestionale (login e 2FA del gestionale,
# decisione del responsabile del 14/12/2026, niente Cloudflare Access): senza il cookie dell'anteprima il Worker manda
# alla pagina d'accesso del gestionale (302); se manca qualcosa (chiave API, gestionale non raggiungibile) rifiuta (403
# "anteprima-riservata"). Dice sempre ai motori di ricerca di non indicizzare. Codice: src/lib/anteprima.ts.
# Dopo il deploy: la pagina NON deve rispondere 200 a chi non e' entrato (deve mandare all'accesso o rifiutare).
# Se risponde aperta: ritorno automatico alla versione di prima (o ritiro dell'indirizzo) e STOP.
# Esito: 0 pubblicato; 1 fermo prima del deploy; 2 deploy non riuscito; 3 controllo fallito e TORNATO INDIETRO (STOP);
# 4 controllo fallito e ritorno non riuscito (URGENTE).
param([switch]$Prova)
$ErrorActionPreference = "Stop"
$Scadenza = [DateTimeOffset]::Parse("2027-01-31T23:59:00+01:00")
$Nome = "werent-anteprima"
$Host_ = "anteprima.werentsrl.com"
$Sito = "https://$Host_"
Set-Location (Split-Path -Parent $PSScriptRoot)
$Registro = Join-Path (Get-Location) "deploy\rilasci-anteprima.log"

function Annota([string]$riga) {
  $r = "$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')  $riga"
  [IO.File]::AppendAllText($Registro, "$r`r`n", [Text.UTF8Encoding]::new($false))
  Write-Host $r
}
function Esci([int]$codice, [string]$motivo) {
  Annota "ESITO $codice : $motivo"
  Write-Host "ESITO $codice : $motivo" -ForegroundColor $(if ($codice -eq 0) { "Green" } else { "Red" })
  exit $codice
}
function GitOk([string[]]$a) {
  $ErrorActionPreference = "Continue"
  $o = & git @a 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { Esci 1 "git $($a -join ' ') non e' riuscito: $o" }
  return ($o -join "`n")
}
function GitElenco([string[]]$a) {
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
# L'anteprima e' "chiusa" se chi non e' entrato viene mandato all'accesso del gestionale (302 con Location che inizia
# con https://gestionale.werentsrl.com/anteprima-accesso) oppure rifiutato dal Worker (403 con il segno
# "anteprima-riservata"). "Aperta" = 200.
function StatoAnteprima {
  for ($i = 1; $i -le 4; $i++) {
    try {
      $req = [Net.HttpWebRequest]::Create("$Sito/")
      $req.AllowAutoRedirect = $false; $req.Timeout = 30000; $req.Headers.Add("Cache-Control", "no-cache")
      try { $resp = $req.GetResponse() } catch [Net.WebException] { $resp = $_.Exception.Response }
      if ($resp) {
        $code = [int]$resp.StatusCode; $loc = $resp.Headers["Location"]
        $corpo = ""; try { $corpo = (New-Object IO.StreamReader($resp.GetResponseStream())).ReadToEnd() } catch { }
        $resp.Close()
        if ($code -eq 302 -and $loc -and $loc.StartsWith("https://gestionale.werentsrl.com/anteprima-accesso")) { return "chiusa-gestionale" }
        if ($code -eq 403 -and $corpo -match "anteprima-riservata") { return "chiusa-worker" }
        if ($code -eq 200) { return "APERTA" }
        $ultimo = "risposta $code"
      }
    } catch { $ultimo = $_.Exception.Message }
    Start-Sleep -Seconds 15
  }
  return "non risponde ($ultimo)"
}
function VersioneOnline {
  $r = Passo "versione online dell'anteprima" "npx wrangler deployments status --name $Nome --json"
  if ($r.rc -ne 0) { return $null }
  try {
    $d = $r.out.Substring($r.out.IndexOf("{")) | ConvertFrom-Json
    return (@($d.versions) | Sort-Object { [double]$_.percentage } -Descending | Select-Object -First 1).version_id
  } catch { return $null }
}

if ([DateTimeOffset]::Now -ge $Scadenza) { Esci 1 "la pubblicazione automatica e' scaduta il 31/01/2027." }
$ramo = GitOk @("rev-parse", "--abbrev-ref", "HEAD")
if ($ramo -ne "prenotazione-nativa") { Esci 1 "sei sul ramo '$ramo': l'anteprima si pubblica da prenotazione-nativa." }
$sporchi = (GitElenco @("diff", "--name-only", "HEAD")) + (GitElenco @("diff", "--cached", "--name-only"))
if ($sporchi) { Esci 1 "ci sono modifiche non committate:`n$sporchi" }
$nuovi = GitElenco @("ls-files", "--others", "--exclude-standard", "--", "src", "public")
if ($nuovi) { Esci 1 "file non committati in src o public (finirebbero nell'anteprima):`n$nuovi" }
$commit = GitOk @("rev-parse", "HEAD")
Annota "inizio $(if ($Prova) { 'PROVA' } else { 'pubblicazione' }) dell'anteprima, commit $($commit.Substring(0, 7))"

$r = Passo "npm ci" "npm ci --no-audit --no-fund"
if ($r.rc -ne 0) { Esci 1 "npm ci non riuscito: niente pubblicato." }
$r = Passo "controllo dei tipi" "npx tsc --noEmit -p tsconfig.json"
if ($r.rc -ne 0) { Esci 1 "controllo dei tipi non riuscito: niente pubblicato." }
$r = Passo "compilazione" "npm run build"
$conf = ".output\server\wrangler.json"
if ($r.rc -ne 0 -or -not (Test-Path $conf)) { Esci 1 "compilazione non riuscita: niente pubblicato." }
if (GitElenco @("diff", "--name-only", "HEAD")) { Esci 1 "la compilazione ha cambiato file tracciati (contenuto): da committare prima." }
GitOk @("checkout", "--", "src/routeTree.gen.ts") | Out-Null

# Configurazione riscritta: SOLO il Worker dell'anteprima e SOLO il suo indirizzo.
$j = Get-Content $conf -Raw | ConvertFrom-Json
$j.name = $Nome
$j | Add-Member -Force -NotePropertyName routes -NotePropertyValue @(@{ pattern = $Host_; custom_domain = $true })
$j | Add-Member -Force -NotePropertyName workers_dev -NotePropertyValue $false
$j | Add-Member -Force -NotePropertyName preview_urls -NotePropertyValue $false
if (-not $j.vars) { $j | Add-Member -Force -NotePropertyName vars -NotePropertyValue ([pscustomobject]@{}) }
$j.vars | Add-Member -Force -NotePropertyName ANTEPRIMA -NotePropertyValue "1"
$j.vars | Add-Member -Force -NotePropertyName WERENT_API_URL -NotePropertyValue "https://gestionale.werentsrl.com"
# canonical, hreflang e sitemap dell'anteprima puntano all'anteprima (src/lib/ambiente.ts)
$j.vars | Add-Member -Force -NotePropertyName SITE_URL -NotePropertyValue $Sito
foreach ($p in @("route", "zone_id")) { if ($j.PSObject.Properties[$p]) { $j.PSObject.Properties.Remove($p) } }
[IO.File]::WriteAllText((Resolve-Path $conf), ($j | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))
$ric = Get-Content $conf -Raw | ConvertFrom-Json
$rotte = @($ric.routes)
if ($ric.name -ne $Nome -or $rotte.Count -ne 1 -or $rotte[0].pattern -ne $Host_ -or $ric.vars.ANTEPRIMA -ne "1" -or $ric.workers_dev) {
  Esci 1 "la configurazione riscritta non e' quella dell'anteprima: niente pubblicato."
}

if ($Prova) {
  Annota "PROVA: anteprima ora: $(StatoAnteprima)"
  Esci 0 "PROVA riuscita: controlli, tipi, compilazione e configurazione dell'anteprima a posto. Niente pubblicato."
}

$prima = VersioneOnline
Annota "versione dell'anteprima PRIMA: $(if ($prima) { $prima } else { '(nessuna: primo deploy)' })"
$r = Passo "deploy dell'anteprima" "npx wrangler deploy --config .output/server/wrangler.json"
if ($r.rc -ne 0) { Esci 2 "deploy non riuscito (codice $($r.rc))." }
$nuova = if ($r.out -match "Current Version ID:\s*([0-9a-f-]{36})") { $Matches[1] } else { "(non letta)" }
Annota "versione NUOVA dell'anteprima: $nuova (commit $($commit.Substring(0, 7)))"

Start-Sleep -Seconds 20
$stato = StatoAnteprima
if ($stato -like "chiusa-*") { Esci 0 "anteprima pubblicata: versione $nuova (commit $($commit.Substring(0, 7))), $stato." }
# Non raggiungibile (per esempio certificato del nuovo indirizzo ancora in preparazione) non e' un pericolo: non e' aperta.
if ($stato -like "non risponde*") { Esci 0 "anteprima pubblicata (versione $nuova) ma l'indirizzo non risponde ancora: $stato. Da ricontrollare." }
Annota "controllo fallito: anteprima $stato"
if ($prima) {
  $rb = Passo "ritorno indietro" "npx wrangler rollback $prima --name $Nome --message `"ritorno automatico: controllo fallito`" --yes"
  Start-Sleep -Seconds 20
  if ($rb.rc -eq 0 -and ((StatoAnteprima) -like "chiusa-*")) { Esci 3 "anteprima $stato con la versione ${nuova}: TORNATO INDIETRO alla $prima. STOP." }
} else {
  $rb = Passo "ritiro dell'anteprima (primo deploy)" "npx wrangler delete --name $Nome --force"
  if ($rb.rc -eq 0) { Esci 3 "anteprima $stato al primo deploy: Worker dell'anteprima ritirato. STOP." }
}
Esci 4 "URGENTE: anteprima $stato e il ritorno indietro non e' riuscito."
