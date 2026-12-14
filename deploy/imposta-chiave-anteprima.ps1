# CHIAVE DEL COLLEGAMENTO TRA L'ANTEPRIMA DEL SITO E IL GESTIONALE (decisione del responsabile del 14/12/2026).
# Lo lancia SOLO il responsabile, dalla cartella del gestionale, dopo il primo deploy dell'anteprima:
#   powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\imposta-chiave-anteprima.ps1
# Prima, nel gestionale: Impostazioni > Collegamento con il sito > nuova chiave «Anteprima sito» > copia la chiave
# (si vede una volta sola). Qui la incolli in un campo nascosto: va direttamente nei segreti del Worker dell'anteprima
# (werent-anteprima), senza comparire sullo schermo ne' in nessun registro. Il sito vero non viene toccato.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$s = Read-Host -AsSecureString "Incolla la chiave del gestionale per l'anteprima (non si vede) e premi Invio"
$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
if ($v.Length -lt 20 -or $v -match '\s') { Write-Host "La chiave non sembra giusta: non ho cambiato niente." -ForegroundColor Red; exit 1 }
$v | & npx wrangler secret put WERENT_API_KEY --name werent-anteprima
$rc = $LASTEXITCODE; $v = $null
if ($rc -ne 0) { Write-Host "Non riuscito (codice $rc)." -ForegroundColor Red; exit 1 }
Write-Host "Fatto: l'anteprima ora legge sedi, flotta e prezzi dal gestionale." -ForegroundColor Green
