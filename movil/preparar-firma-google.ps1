# Prepara una copia cifrada de la firma de Condomia que solo Google Play puede abrir. No manda nada: el archivo lo sube el dueño.
# Sirve para que quien ya instaló la app desde Condomia reciba la de Google Play encima, sin quitarla (docs/GOOGLE_PLAY.md).
# Uso, en la carpeta de Condomia:  powershell -ExecutionPolicy Bypass -File movil\preparar-firma-google.ps1
param(
  [string]$Carpeta = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Firma de Condomia'),
  [string]$Descargas = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path
)
$ErrorActionPreference = 'Stop'

function Ultimo($nombre) { Get-ChildItem $Descargas -Filter $nombre -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }

$pfx = Join-Path $Carpeta 'condomia.pfx'
if (-not (Test-Path $pfx)) { throw "No encuentro la firma en «$Carpeta». Es la carpeta que creó crear-firma.ps1." }
$pepk = Ultimo 'pepk*.jar'
$llave = Ultimo 'encryption_public_key*.pem'
if (-not $pepk -or -not $llave) { throw "Faltan en «$Descargas» los dos archivos que da Google Play en «Cambiar clave»: la herramienta PEPK (pepk.jar) y la clave de encriptación (encryption_public_key.pem)." }
if (-not (Get-Command java -ErrorAction SilentlyContinue)) { throw 'Falta Java. Instálalo con:  winget install Microsoft.OpenJDK.21   Después cierra esta ventana, abre otra y repite.' }

$salida = Join-Path $Carpeta 'firma-para-google.zip'
if (Test-Path $salida) { Remove-Item $salida }
$env:FIRMA_CLAVE = (Get-Content (Join-Path $Carpeta 'FIRMA_ANDROID_CLAVE.txt') -Raw).Trim()
$ErrorActionPreference = 'Continue' # Java escribe avisos donde PowerShell espera errores
try {
  $alias = (& keytool -J'-Duser.language=en' -list -v -keystore $pfx -storetype PKCS12 -storepass:env FIRMA_CLAVE 2>$null | Select-String '^Alias name: (.+)$' | Select-Object -First 1).Matches.Groups[1].Value.Trim()
  & java -jar $pepk.FullName "--keystore=$pfx" "--alias=$alias" "--output=$salida" --include-cert --rsa-aes-encryption "--encryption-key-path=$($llave.FullName)" "--keystore-pass=$env:FIRMA_CLAVE" "--key-pass=$env:FIRMA_CLAVE" 2>&1 | ForEach-Object { "$_" }
} finally {
  Remove-Item Env:FIRMA_CLAVE
}
if (-not (Test-Path $salida)) { throw 'No se pudo preparar. Copia el mensaje de arriba, sin ninguna contraseña, y mándamelo.' }
Write-Host "Lista. Sube a Google Play el archivo «$salida»."
