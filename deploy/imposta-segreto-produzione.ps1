# CHIAVE DEL COLLEGAMENTO TRA IL SITO VERO (www.werentsrl.com) E IL GESTIONALE (messa online del 16/12/2026).
# Lo lancia SOLO il responsabile, dalla cartella del gestionale, PRIMA di pubblicare il sito nuovo:
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\imposta-segreto-produzione.ps1
# Prima, nel gestionale: Impostazioni > Collegamento con il sito > nuova chiave "Sito www.werentsrl.com", NON di prova,
# con indirizzo https://www.werentsrl.com > copia la chiave (si vede una volta sola).
# Qui la incolli in un campo nascosto: va nei segreti del Worker del sito, senza comparire sullo schermo ne' nei registri.
# Cosa succede al sito online: Cloudflare crea una versione nuova con lo STESSO codice di adesso piu' il segreto. Il sito
# di prima (RentHub) non legge questa chiave, quindi per i clienti non cambia niente; lo script lo controlla.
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
  # Stato e titolo, senza seguire i rimandi: bastano per dire che online c'e' ancora lo stesso sito.
  try {
    $r = Invoke-WebRequest -Uri "$Sito$percorso" -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 0 -ErrorAction SilentlyContinue -Headers @{ "Cache-Control" = "no-cache" }
    $t = if ($r.Content -match "<title[^>]*>([^<]*)</title>") { $Matches[1] } else { "" }
    return "$($r.StatusCode) $t"
  } catch { return "non risponde" }
}
function Foto { return (@("/", "/prenota", "/contatti") | ForEach-Object { "$_ = $(Pagina $_)" }) -join "; " }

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
  return ""
}

$s = Read-Host -AsSecureString "Incolla la chiave del gestionale per il SITO VERO (non si vede) e premi Invio"
$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
if ($v.Length -lt 20 -or $v -notmatch '^wr_\S+$') { $v = $null; Write-Host "La chiave non sembra giusta (comincia con wr_): non ho cambiato niente." -ForegroundColor Red; exit 1 }

$problema = ProblemaChiave $v
if ($problema) { $v = $null; Write-Host "Chiave NON salvata: $problema. Non ho cambiato niente." -ForegroundColor Red; exit 1 }
Write-Host "Chiave giusta: il gestionale la accetta per il sito vero."

$prima = Foto
if ($prima -match "non risponde") { $v = $null; Write-Host "Il sito non risponde adesso ($prima): non ho cambiato niente." -ForegroundColor Red; exit 1 }
$ErrorActionPreference = "Continue"
$out = ($v | & npx wrangler secret put WERENT_API_KEY --name $Nome 2>&1 | ForEach-Object { "$_" }) -join "`n"
$rc = $LASTEXITCODE
$soloSalvata = $false
if ($rc -ne 0 -and $out -match "10215|isn't currently deployed") {
  Write-Host "L'ultima versione non e' quella online (succede dopo un ritorno indietro): salvo la chiave senza toccare il sito."
  $out = ($v | & npx wrangler versions secret put WERENT_API_KEY --name $Nome 2>&1 | ForEach-Object { "$_" }) -join "`n"
  $rc = $LASTEXITCODE
  $soloSalvata = $true
}
# Nei messaggi la chiave non dovrebbe mai esserci; se ci fosse, si toglie prima di mostrarli.
$out = $out.Replace($v, "(chiave)"); $v = $null
if ($rc -ne 0) {
  Write-Host $out
  Write-Host "Non riuscito (codice $rc): il sito resta com'era." -ForegroundColor Red
  exit 1
}
for ($i = 1; $i -le 4; $i++) {
  Start-Sleep -Seconds 10
  $dopo = Foto
  if ($dopo -eq $prima) { break }
}
if ($dopo -ne $prima) {
  Write-Host "Chiave inserita, ma il sito risponde in modo diverso da prima. Avvisa subito Claude." -ForegroundColor Red
  Write-Host "  prima: $prima"
  Write-Host "  dopo:  $dopo"
  exit 1
}
if ($soloSalvata) {
  Write-Host "Fatto: chiave salvata, sito online invariato. Servira' alla prossima pubblicazione del sito nuovo." -ForegroundColor Green
  exit 0
}
Write-Host "Fatto: chiave inserita e sito online invariato. Ora si puo' pubblicare il sito nuovo." -ForegroundColor Green
