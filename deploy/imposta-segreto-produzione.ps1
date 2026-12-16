# CHIAVE DEL COLLEGAMENTO TRA IL SITO VERO (www.werentsrl.com) E IL GESTIONALE (messa online del 16/12/2026).
# Lo lancia SOLO il responsabile, dalla cartella del gestionale, PRIMA di pubblicare il sito nuovo:
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\imposta-segreto-produzione.ps1
# Prima, nel gestionale: Impostazioni > Collegamento con il sito > nuova chiave "Sito www.werentsrl.com", NON di prova,
# con indirizzo https://www.werentsrl.com > copia la chiave (si vede una volta sola).
# Qui la incolli in un campo nascosto: va nei segreti del Worker del sito, senza comparire sullo schermo ne' nei registri.
# Cosa succede al sito online: Cloudflare crea una versione nuova con lo STESSO codice di adesso piu' il segreto. Il sito
# di prima (RentHub) non legge questa chiave, quindi per i clienti non cambia niente; lo script lo controlla.
# Gli altri segreti restano come sono.
$ErrorActionPreference = "Stop"
$Nome = "werent-fleet-manager"
$Sito = "https://www.werentsrl.com"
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

$s = Read-Host -AsSecureString "Incolla la chiave del gestionale per il SITO VERO (non si vede) e premi Invio"
$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
if ($v.Length -lt 20 -or $v -notmatch '^wr_\S+$') { $v = $null; Write-Host "La chiave non sembra giusta (comincia con wr_): non ho cambiato niente." -ForegroundColor Red; exit 1 }

$prima = Foto
if ($prima -match "non risponde") { $v = $null; Write-Host "Il sito non risponde adesso ($prima): non ho cambiato niente." -ForegroundColor Red; exit 1 }
$ErrorActionPreference = "Continue"
$v | & npx wrangler secret put WERENT_API_KEY --name $Nome
$rc = $LASTEXITCODE; $v = $null
if ($rc -ne 0) {
  Write-Host "Non riuscito (codice $rc): il sito resta com'era." -ForegroundColor Red
  Write-Host "Se il messaggio dice che l'ultima versione non e' quella online (succede dopo un ritorno indietro), scrivilo a Claude."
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
Write-Host "Fatto: chiave inserita e sito online invariato. Ora si puo' pubblicare il sito nuovo." -ForegroundColor Green
