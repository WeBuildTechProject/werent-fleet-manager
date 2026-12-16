# CHIAVE DEL COLLEGAMENTO TRA IL SITO VERO (www.werentsrl.com) E IL GESTIONALE (messa online del 16/12/2026).
# Lo lancia SOLO il responsabile, dalla cartella del gestionale, PRIMA di pubblicare il sito nuovo:
#   powershell -ExecutionPolicy Bypass -File ..\werent-site-produzione\deploy\imposta-segreto-produzione.ps1
# (va bene ogni cartella del sito con le librerie installate, anche ..\werent-site). Basta il gestionale 1.0.263: la 1.0.271
# serve solo per pubblicare il sito.
# Prima, nel gestionale: Impostazioni > Collegamento con il sito > nuova chiave "Sito www.werentsrl.com", NON di prova,
# con indirizzo https://www.werentsrl.com > copia la chiave (si vede una volta sola).
# Qui la incolli in un campo nascosto: va nei segreti del Worker del sito, senza comparire sullo schermo ne' nei registri.
# Cosa succede al sito online: Cloudflare crea una versione nuova con lo STESSO codice di adesso piu' il segreto. Il sito
# di prima (RentHub) non usa questa chiave, quindi per i clienti non cambia niente; lo script lo controlla.
# Gli altri segreti restano come sono.
# PRIMA di salvarla la chiave si prova sul gestionale: deve essere accettata e non essere quella di prova dell'anteprima.
# SE E' GIA' STATA SALVATA UNA CHIAVE SBAGLIATA: si rilancia questo script con quella giusta. Dopo un ritorno indietro
# Cloudflare rifiuta il salvataggio normale (errore 10215: l'ultima versione non e' quella online): lo script allora la
# salva in una versione nuova NON messa online. Il sito dei clienti resta com'e' e la chiave serve alla pubblicazione
# seguente: pubblica-produzione.ps1 prova una ricerca vera e torna indietro da solo se la chiave non va.
$ErrorActionPreference = "Stop"
$Nome = "werent-fleet-manager"
$Sito = "https://www.werentsrl.com"
$Gestionale = "https://gestionale.werentsrl.com"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
Set-Location (Split-Path -Parent $PSScriptRoot)

function Pagina([string]$percorso) {
  # Stato, titolo e nomi dei file di programma (cambiano se cambia il codice), senza seguire i rimandi.
  try {
    $r = Invoke-WebRequest -Uri "$Sito$percorso" -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 0 -ErrorAction SilentlyContinue -Headers @{ "Cache-Control" = "no-cache" }
    $t = if ($r.Content -match "<title[^>]*>([^<]*)</title>") { $Matches[1] } else { "" }
    $f = [regex]::Matches("$($r.Content)", '/assets/[\w.-]+\.(js|css)') | ForEach-Object { $_.Value } | Sort-Object -Unique
    return "$($r.StatusCode) $t [$($f -join ' ')]"
  } catch { return "non risponde" }
}
function Foto { return (@("/", "/prenota", "/contatti") | ForEach-Object { "$_ = $(Pagina $_)" }) -join "; " }

# ID della versione online, o $null. Si usa npx.cmd e non npx: lo npx.ps1 di Node riscrive da solo la riga di comando.
function VersioneOnline {
  $ErrorActionPreference = "Continue"
  for ($i = 1; $i -le 3; $i++) {
    if ($i -gt 1) { Start-Sleep -Seconds 5 }
    $o = (& npx.cmd wrangler deployments status --name $Nome --json 2>&1 | ForEach-Object { "$_" }) -join "`n"
    if ($LASTEXITCODE -ne 0) { continue }
    try {
      $d = $o.Substring($o.IndexOf("{")) | ConvertFrom-Json
      $id = "$((@($d.versions) | Sort-Object { [double]$_.percentage } -Descending | Select-Object -First 1).version_id)"
      if ($id -match '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') { return $id }
    } catch { }
  }
  return $null
}

# Perche' la chiave non va bene, oppure "" se va bene. Mai la chiave ne' il testo dell'errore: solo il numero.
function ProblemaChiave([string]$chiave) {
  try {
    $c = Invoke-RestMethod -Uri "$Gestionale/api/public/v1/config?lang=it" -Headers @{ Authorization = "Bearer $chiave" } -TimeoutSec 30 -MaximumRedirection 0 -ErrorAction Stop
  } catch {
    $n = 0; try { $n = [int]$_.Exception.Response.StatusCode } catch { }
    if ($n -eq 401 -or $n -eq 403) { return "il gestionale non la riconosce (risposta $n): sbagliata, incompleta o revocata" }
    if ($n) { return "il gestionale ha risposto ${n}: riprova tra poco" }
    return "il gestionale non risponde: riprova tra poco"
  }
  if ($c.siteTest -eq $true) { return "e' la chiave di PROVA (anteprima): serve quella del sito vero" }
  if ($c.siteTest -isnot [bool]) { return "il gestionale non dice se e' una chiave di prova (versione troppo vecchia?)" }
  # Solo un avviso: la chiave si puo' inserire anche prima di compilare le franchigie (dalla 1.0.271 una protezione senza
  # franchigie non si vende online). "rules.protectionRequired" manca nelle versioni di prima: vale come non obbligatoria.
  if ($c.PSObject.Properties["protections"] -and @($c.protections).Count -eq 0) {
    $script:Avviso = "AVVISO: adesso il gestionale non ha nessuna protezione da vendere online" + $(
      if ($c.rules.protectionRequired -eq $true) { ", e la protezione e' obbligatoria: nessuno potrebbe prenotare dal sito." } else { "." }
    ) + " La chiave va bene lo stesso; prima di pubblicare il sito vanno compilate le franchigie nel gestionale (Tariffe > Protezioni)."
  }
  return ""
}
$Avviso = ""

# Prima di chiedere la chiave: librerie, accesso a Cloudflare e sito a posto.
if (-not (Test-Path "node_modules\.bin\wrangler.cmd")) {
  Write-Host "Mancano le librerie in $(Get-Location): chiedi a Claude di installarle. Non ho cambiato niente." -ForegroundColor Red
  exit 1
}
Write-Host "Controllo il sito online (qualche secondo)..."
$idPrima = VersioneOnline
if (-not $idPrima) {
  Write-Host "Non riesco a leggere da Cloudflare la versione online del sito. Non ho cambiato niente." -ForegroundColor Red
  Write-Host "Se l'accesso a Cloudflare e' scaduto, lancia queste due righe e poi di nuovo questo comando:"
  Write-Host "  cd `"$(Get-Location)`""
  Write-Host "  npx.cmd wrangler login"
  exit 1
}
Write-Host "Versione online adesso: $idPrima"
$prima = Foto
if ($prima -match "non risponde") { Write-Host "Il sito non risponde adesso ($prima). Non ho cambiato niente: riprova tra poco." -ForegroundColor Red; exit 1 }

$s = Read-Host -AsSecureString "Incolla la chiave del gestionale per il SITO VERO (non si vede) e premi Invio"
$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
if ($v.Length -lt 20 -or $v -notmatch '^wr_\S+$') { $v = $null; Write-Host "La chiave non sembra giusta (comincia con wr_): non ho cambiato niente." -ForegroundColor Red; exit 1 }

$problema = ProblemaChiave $v
if ($problema) { $v = $null; Write-Host "Chiave NON salvata: $problema. Non ho cambiato niente." -ForegroundColor Red; exit 1 }
Write-Host "Chiave giusta: il gestionale la accetta per il sito vero. La salvo su Cloudflare..."

$ErrorActionPreference = "Continue"
$out = ($v | & npx.cmd wrangler secret put WERENT_API_KEY --name $Nome 2>&1 | ForEach-Object { "$_" }) -join "`n"
$rc = $LASTEXITCODE
$soloSalvata = $false
if ($rc -ne 0 -and $out -match "10215|isn't currently deployed") {
  Write-Host "L'ultima versione non e' quella online (succede dopo un ritorno indietro): salvo la chiave senza toccare il sito."
  $out = ($v | & npx.cmd wrangler versions secret put WERENT_API_KEY --name $Nome 2>&1 | ForEach-Object { "$_" }) -join "`n"
  $rc = $LASTEXITCODE
  $soloSalvata = $true
}
# Nei messaggi la chiave non dovrebbe mai esserci; se ci fosse, si toglie prima di mostrarli.
$out = $out.Replace($v, "(chiave)"); $v = $null
if ($rc -ne 0) {
  Write-Host $out
  Write-Host "Non riuscito (codice $rc): chiave non salvata, il sito resta com'era." -ForegroundColor Red
  exit 1
}
for ($i = 1; $i -le 4; $i++) {
  Start-Sleep -Seconds 10
  $dopo = Foto
  if ($dopo -eq $prima) { break }
}
$idDopo = VersioneOnline
if (-not $idDopo) { $idDopo = "(non letta)" }
if ($dopo -ne $prima) {
  Write-Host "Chiave salvata, ma il sito risponde in modo diverso da prima. Avvisa subito Claude e incolla queste righe." -ForegroundColor Red
  Write-Host "  versione: prima $idPrima, adesso $idDopo"
  Write-Host "  prima: $prima"
  Write-Host "  dopo:  $dopo"
  exit 1
}
Write-Host "Versione online: prima $idPrima, adesso $idDopo. Pagine e programmi del sito uguali a prima."
# Alla fine, dove si legge.
if ($Avviso) { Write-Host $Avviso -ForegroundColor Yellow }
if ($soloSalvata) {
  Write-Host "Fatto: chiave salvata, sito online invariato. Servira' alla prossima pubblicazione del sito nuovo." -ForegroundColor Green
  exit 0
}
Write-Host "Fatto: chiave inserita e sito online invariato. Puoi scrivere a Claude che la chiave e' a posto." -ForegroundColor Green
