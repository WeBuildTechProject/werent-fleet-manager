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
# Anche i file statici passano dal cancello (assets.run_worker_first e collegamento ASSETS_ANTEPRIMA, vedi sotto) e i
# log delle richieste sono spenti. Prima del deploy: scripts/prova-ingresso-anteprima.mjs sulla compilazione vera.
# Dopo il deploy: la home e i file statici (llms.txt, /img, /assets, /font, icona) NON devono rispondere 2xx a chi non
# e' entrato (devono mandare all'accesso o rifiutare). Senza risposta si riprova per circa 10 minuti, anche chiedendo
# l'indirizzo al DNS 1.1.1.1 e forzando l'IP (la cache DNS di Windows puo' tenere il nome come inesistente).
# Se risponde aperta (qualunque 2xx): ritorno automatico alla versione di prima (o ritiro dell'indirizzo) e STOP.
# Esito: 0 pubblicata e verificata chiusa (o -Prova riuscita); 1 fermo prima del deploy; 2 deploy non riuscito;
# 3 anteprima APERTA e TORNATO INDIETRO (STOP); 4 anteprima APERTA e ritorno non riuscito (URGENTE);
# 5 pubblicata ma NON VERIFICATA (ne' chiusa ne' aperta per circa 10 minuti, motivo nel registro): da ricontrollare.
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
  Write-Host "ESITO $codice : $motivo" -ForegroundColor $(if ($codice -eq 0) { "Green" } elseif ($codice -eq 5) { "Yellow" } else { "Red" })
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
# --- inizio controllo dell'anteprima (lo estrae e lo prova scripts/controllo-anteprima.test.mjs) ---
# L'anteprima e' "chiusa" se chi non e' entrato viene mandato all'accesso del gestionale (302 con Location che inizia
# con https://gestionale.werentsrl.com/anteprima-accesso) oppure rifiutato dal Worker (403 con il segno
# "anteprima-riservata"). (revisione del 14/12/2026, secondo giro) "APERTA" = QUALUNQUE risposta 2xx (non solo 200):
# ritorno indietro e STOP. Ogni altra risposta, o nessuna risposta, e' "non verificata", sempre con il motivo.
# (revisione del 14/12/2026, punto ALTO) Si controllano la home e i file statici veri della compilazione (llms.txt, un
# file di /img, uno di /assets, uno di /font, l'icona): tutti chiusi, altrimenti l'anteprima non e' verificata.
$PercorsiControllo = @("/")
# "Non verificata": si riprova per circa 10 minuti prima di arrendersi (esito 5).
$AttesaMassimaS = 600
$PausaS = 20
# (revisione del 14/12/2026, secondo giro) Dopo il primo deploy la cache DNS di Windows teneva il nome come inesistente:
# se la richiesta normale non ha risposta, si chiede l'indirizzo a un DNS esterno (1.1.1.1) e si riprova con l'IP
# forzato (curl.exe --resolve: stesso nome, quindi stesso certificato e stesso Host).
$RisolviIp = {
  param([string]$nome)
  $r = Resolve-DnsName -Name $nome -Server 1.1.1.1 -Type A -DnsOnly -QuickTimeout -ErrorAction Stop
  return (@($r) | Where-Object { $_.IPAddress } | Select-Object -First 1).IPAddress
}
function ClassificaRisposta([int]$code, [string]$loc, [string]$corpo) {
  if ($code -eq 302 -and $loc -and $loc.StartsWith("https://gestionale.werentsrl.com/anteprima-accesso")) { return "chiusa-gestionale" }
  if ($code -eq 403 -and $corpo -match "anteprima-riservata") { return "chiusa-worker" }
  if ($code -ge 200 -and $code -le 299) { return "APERTA (risposta $code)" }
  if ($loc) { return "non verificata (risposta $code verso $loc)" }
  return "non verificata (risposta $code)"
}
# Richiesta normale. Restituisce @{ code; loc; corpo }; senza risposta lancia un errore con il motivo.
function RichiestaDiretta([string]$url) {
  $ErrorActionPreference = "Continue"
  $req = [Net.HttpWebRequest]::Create($url)
  $req.AllowAutoRedirect = $false; $req.Timeout = 30000; $req.Headers.Add("Cache-Control", "no-cache")
  $resp = $null
  try { $resp = $req.GetResponse() } catch {
    $e = $_.Exception
    while ($e -and -not ($e -is [Net.WebException])) { $e = $e.InnerException }
    if ($e -and $e.Response) { $resp = $e.Response }
    else {
      $m = if ($e) { "$($e.Status): $($e.Message)" } else { "$($_.Exception.Message)" }
      if (-not $m.Trim()) { $m = "nessuna risposta, nessun messaggio di errore" }
      throw $m
    }
  }
  try {
    $corpo = ""; try { $corpo = (New-Object IO.StreamReader($resp.GetResponseStream())).ReadToEnd() } catch { }
    return @{ code = [int]$resp.StatusCode; loc = "$($resp.Headers['Location'])"; corpo = $corpo }
  } finally { $resp.Close() }
}
# Richiesta con l'IP forzato (curl.exe di Windows). Restituisce @{ code; loc; corpo }; senza risposta lancia il motivo.
function RichiestaConIp([string]$url, [string]$ip) {
  $ErrorActionPreference = "Continue"
  $u = [Uri]$url
  $ipR = if ($ip.Contains(":")) { "[$ip]" } else { $ip }
  $tmp = [IO.Path]::GetTempFileName(); $err = [IO.Path]::GetTempFileName()
  try {
    # Solo il riassunto (-w) sull'uscita; i messaggi di curl in un file a parte, per il motivo.
    $out = & curl.exe -s -S -o $tmp --stderr $err -w "%{http_code}|%{redirect_url}" --max-time 30 `
      -H "Cache-Control: no-cache" --resolve "$($u.Host):$($u.Port):$ipR" $url
    $rc = $LASTEXITCODE
    $testo = (@($out) -join " ").Trim()
    $ok = ($rc -eq 0) -and ($testo -match '^(\d{3})\|(\S*)$')
    if (-not $ok -or $Matches[1] -eq "000") {
      $msg = ""; try { $msg = ([IO.File]::ReadAllText($err) -replace '\s+', ' ').Trim() } catch { }
      if (-not $msg) { $msg = "nessun messaggio" }
      throw "curl.exe con IP $ip, codice ${rc}: $msg"
    }
    $code = [int]$Matches[1]; $loc = $Matches[2]
    $corpo = ""; try { $corpo = [IO.File]::ReadAllText($tmp) } catch { }
    return @{ code = $code; loc = $loc; corpo = $corpo }
  } finally { Remove-Item -Force -ErrorAction SilentlyContinue $tmp, $err }
}
# Un tentativo su un percorso: "chiusa-...", "APERTA (...)" o "non verificata (motivo)". Il motivo c'e' sempre.
function StatoPercorso([string]$percorso) {
  $url = "$Sito$percorso"
  try {
    $r = RichiestaDiretta $url
    return ClassificaRisposta $r.code $r.loc $r.corpo
  } catch { $motivo = "$($_.Exception.Message)"; if (-not $motivo.Trim()) { $motivo = "nessuna risposta" } }
  $nome = ([Uri]$Sito).Host
  $ip = $null
  try { $ip = & $RisolviIp $nome } catch { return "non verificata (non risponde: $motivo; DNS 1.1.1.1: $($_.Exception.Message))" }
  if (-not $ip) { return "non verificata (non risponde: $motivo; DNS 1.1.1.1: nessun indirizzo per $nome)" }
  try {
    $r = RichiestaConIp $url $ip
    return "$(ClassificaRisposta $r.code $r.loc $r.corpo) [con IP $ip dal DNS 1.1.1.1; senza: $motivo]"
  } catch { return "non verificata (non risponde: $motivo; con IP $ip dal DNS 1.1.1.1: $($_.Exception.Message))" }
}
# Un giro su tutti i percorsi: APERTA se uno qualunque e' aperto; chiusa solo se lo sono tutti.
function StatoAnteprima {
  $nonVerificata = $null; $primo = $null
  foreach ($p in $PercorsiControllo) {
    $s = StatoPercorso $p
    if ($s -like "APERTA*") { return "$s su $p" }
    if ($s -like "chiusa-*") { if (-not $primo) { $primo = $s } }
    elseif (-not $nonVerificata) { $nonVerificata = "$s su $p" }
  }
  if ($nonVerificata) { return $nonVerificata }
  return $primo
}
# Giri ripetuti per circa $AttesaMassimaS secondi finche' l'anteprima non risulta chiusa o aperta.
function AttendiStatoAnteprima {
  $fine = (Get-Date).AddSeconds($AttesaMassimaS); $n = 0
  while ($true) {
    $n++
    $s = StatoAnteprima
    if ($s -like "chiusa-*" -or $s -like "APERTA*") { return $s }
    if ((Get-Date) -ge $fine) { return "$s, ancora dopo $n tentativi in circa $([math]::Round($AttesaMassimaS / 60)) minuti" }
    Write-Host "  anteprima $s : riprovo tra $PausaS secondi"
    Start-Sleep -Seconds $PausaS
  }
}
# --- fine controllo dell'anteprima ---
# --- inizio lettura della versione online (la prova scripts/controllo-anteprima.test.mjs) ---
# (revisione del 15/12/2026, B7) Tre esiti: "trovata" (con id), "nessuna" (Cloudflare dice che il Worker non esiste,
# codice 10007, o che non ha pubblicazioni) e "fallita" (rete, accesso, risposta illeggibile). Prima una lettura fallita
# valeva come "nessuna": dopo un controllo andato male il Worker sarebbe stato ritirato invece di tornare indietro.
$TentativiVersione = 3
$PausaVersioneS = 10
function VersioneOnline {
  $motivo = ""
  for ($i = 1; $i -le $TentativiVersione; $i++) {
    if ($i -gt 1) { Start-Sleep -Seconds $PausaVersioneS }
    $r = Passo "versione online dell'anteprima" "npx wrangler deployments status --name $Nome --json"
    if ($r.rc -eq 0) {
      try {
        $d = $r.out.Substring($r.out.IndexOf("{")) | ConvertFrom-Json
        $id = "$((@($d.versions) | Sort-Object { [double]$_.percentage } -Descending | Select-Object -First 1).version_id)"
        if ($id -match '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') { return @{ esito = "trovata"; id = $id; motivo = "" } }
        $motivo = "risposta senza una versione"
      } catch { $motivo = "risposta illeggibile" }
    } elseif ($r.out -match 'code: 10007\b' -or $r.out -match "The Worker $([regex]::Escape($Nome)) has no deployments") {
      return @{ esito = "nessuna"; id = $null; motivo = "" }
    } else { $motivo = "comando non riuscito (codice $($r.rc))" }
  }
  return @{ esito = "fallita"; id = $null; motivo = "$motivo, $TentativiVersione tentativi" }
}
# --- fine lettura della versione online ---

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
# File veri di questa compilazione da controllare dopo il deploy (il nome dei file di /assets cambia a ogni compilazione).
$pub = (Resolve-Path ".output\public").Path
function PrimoFile([string]$cartella, [string]$filtro) {
  $f = Get-ChildItem -Path (Join-Path $pub $cartella) -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match $filtro } | Sort-Object FullName | Select-Object -First 1
  if (-not $f) { Esci 1 "nella compilazione manca un file di /$cartella da controllare: niente pubblicato." }
  return "/" + $f.FullName.Substring($pub.Length + 1).Replace("\", "/")
}
$PercorsiControllo = @("/", "/llms.txt", (PrimoFile "img" '\.(jpe?g|png|webp|avif|svg)$'), (PrimoFile "assets" '\.js$'),
  (PrimoFile "font" '\.woff2$'), "/favicon.ico")
Annota "percorsi controllati dopo il deploy: $($PercorsiControllo -join ' ')"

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
# (revisione del 14/12/2026, punto ALTO) File statici dietro il cancello. Con "ASSETS" e senza run_worker_first
# Cloudflare servirebbe /llms.txt, /img, /font, /assets e le icone senza chiamare il Worker; e anche chiamandolo, nitro
# (.output/server/index.mjs) li servirebbe da "env.ASSETS" prima di src/server.ts. Quindi: run_worker_first (ogni
# richiesta passa dal Worker) e collegamento con un altro nome, che nitro non vede: i file li serve src/server.ts solo
# dopo il cancello (src/lib/anteprima.ts, fileStaticiAnteprima). Sul sito vero non cambia niente.
if (-not $j.assets) { Esci 1 "la compilazione non ha la sezione assets: niente pubblicato." }
$j.assets | Add-Member -Force -NotePropertyName binding -NotePropertyValue "ASSETS_ANTEPRIMA"
$j.assets | Add-Member -Force -NotePropertyName run_worker_first -NotePropertyValue $true
# Ingresso dell'anteprima: dopo nitro rimette "private, no-store" (nitro mette "public, immutable" su /assets/**, anche
# al 302 del cancello). Vedi deploy/ingresso-anteprima.mjs.
if ($j.main -ne "index.mjs") { Esci 1 "la compilazione non ha main = index.mjs (e' $($j.main)): niente pubblicato." }
Copy-Item -Force "deploy\ingresso-anteprima.mjs" ".output\server\ingresso-anteprima.mjs"
$j.main = "ingresso-anteprima.mjs"
# (revisione del 14/12/2026, punto basso) Log delle richieste spenti nell'anteprima: gli indirizzi contengono codici
# (?codice= dell'accesso, ?t=, ?h=). Sul sito vero restano accesi: punto da decidere col responsabile.
$j | Add-Member -Force -NotePropertyName observability -NotePropertyValue ([pscustomobject]@{ enabled = $false })
[IO.File]::WriteAllText((Resolve-Path $conf), ($j | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))
$ric = Get-Content $conf -Raw | ConvertFrom-Json
$rotte = @($ric.routes)
if ($ric.name -ne $Nome -or $rotte.Count -ne 1 -or $rotte[0].pattern -ne $Host_ -or $ric.vars.ANTEPRIMA -ne "1" -or $ric.workers_dev) {
  Esci 1 "la configurazione riscritta non e' quella dell'anteprima: niente pubblicato."
}
if ($ric.assets.binding -ne "ASSETS_ANTEPRIMA" -or $ric.assets.run_worker_first -ne $true -or $ric.observability.enabled -ne $false -or
    $ric.main -ne "ingresso-anteprima.mjs" -or -not (Test-Path ".output\server\ingresso-anteprima.mjs")) {
  Esci 1 "la configurazione riscritta non tiene i file dietro il cancello o non spegne i log: niente pubblicato."
}
Write-Host "Configurazione dell'anteprima (senza segreti):" -ForegroundColor Cyan
Get-Content $conf | ForEach-Object { Write-Host "  $_" }
# (revisione del 14/12/2026, secondo giro) 301 delle pagine di prima con gclid e utm, come li vedra' il sito vero.
$r = Passo "prova dei redirect delle pagine di prima" "node scripts/prova-redirect.mjs .output"
if ($r.rc -ne 0) { Esci 1 "la prova dei redirect delle pagine di prima non e' riuscita: niente pubblicato.`n$($r.out)" }
# Prova dell'ingresso sulla compilazione vera: senza accesso nessun file e nessuna pagina (scripts/prova-ingresso-anteprima.mjs).
$r = Passo "prova dell'ingresso dell'anteprima" "node scripts/prova-ingresso-anteprima.mjs .output"
if ($r.rc -ne 0) { Esci 1 "la prova dell'ingresso dell'anteprima non e' riuscita: niente pubblicato.`n$($r.out)" }

if ($Prova) {
  Annota "PROVA: anteprima ora: $(StatoAnteprima)"
  Esci 0 "PROVA riuscita: controlli, tipi, compilazione e configurazione dell'anteprima a posto. Niente pubblicato."
}

$letta = VersioneOnline
# Senza sapere a quale versione tornare non si pubblica: il ritorno indietro automatico non ci sarebbe.
if ($letta.esito -eq "fallita") { Esci 1 "versione online dell'anteprima non letta ($($letta.motivo)): niente pubblicato." }
$prima = $letta.id
Annota "versione dell'anteprima PRIMA: $(if ($prima) { $prima } else { '(nessuna: primo deploy)' })"
$r = Passo "deploy dell'anteprima" "npx wrangler deploy --config .output/server/wrangler.json"
if ($r.rc -ne 0) { Esci 2 "deploy non riuscito (codice $($r.rc))." }
$nuova = if ($r.out -match "Current Version ID:\s*([0-9a-f-]{36})") { $Matches[1] } else { "(non letta)" }
Annota "versione NUOVA dell'anteprima: $nuova (commit $($commit.Substring(0, 7)))"

Start-Sleep -Seconds 20
$stato = AttendiStatoAnteprima
if ($stato -like "chiusa-*") { Esci 0 "anteprima pubblicata: versione $nuova (commit $($commit.Substring(0, 7))), $stato." }
# (revisione del 14/12/2026, secondo giro) Mai chiusa ne' aperta per circa 10 minuti (anche col DNS esterno): non e' un
# pericolo provato, ma non e' verificata. Niente ritorno indietro, esito 5 da ricontrollare (non 0).
if ($stato -notlike "APERTA*") { Esci 5 "anteprima pubblicata (versione $nuova) ma NON VERIFICATA: $stato. Da ricontrollare a mano." }
Annota "controllo fallito: anteprima $stato"
if ($prima) {
  $rb = Passo "ritorno indietro" "npx wrangler rollback $prima --name $Nome --message `"ritorno automatico: controllo fallito`" --yes"
  Start-Sleep -Seconds 20
  $dopo = if ($rb.rc -eq 0) { AttendiStatoAnteprima } else { "ritorno non riuscito (codice $($rb.rc))" }
  Annota "dopo il ritorno indietro: anteprima $dopo"
  if ($rb.rc -eq 0 -and $dopo -like "chiusa-*") { Esci 3 "anteprima $stato con la versione ${nuova}: TORNATO INDIETRO alla $prima. STOP." }
} else {
  $rb = Passo "ritiro dell'anteprima (primo deploy)" "npx wrangler delete --name $Nome --force"
  if ($rb.rc -eq 0) { Esci 3 "anteprima $stato al primo deploy: Worker dell'anteprima ritirato. STOP." }
}
Esci 4 "URGENTE: anteprima $stato e il ritorno indietro non e' riuscito."
