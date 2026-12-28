# Crea la firma de la app de Android en esta computadora. No manda nada a ningún lado.
# Uso, en la carpeta de Condomia:  powershell -ExecutionPolicy Bypass -File movil\crear-firma.ps1
# La firma demuestra que una versión nueva es de Condomia. Si se pierde, los vecinos no podrán actualizar sin quitar la app antes.
param([string]$Carpeta = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Firma de Condomia'))
$ErrorActionPreference = 'Stop'
if (Test-Path $Carpeta) { throw "Ya existe «$Carpeta». No se crea otra firma para no perder la primera." }

$bytes = New-Object byte[] 24
$azar = [Security.Cryptography.RandomNumberGenerator]::Create()
$azar.GetBytes($bytes)
$clave = [Convert]::ToBase64String($bytes) -replace '[^A-Za-z0-9]', 'x'

$cert = New-SelfSignedCertificate -Subject 'CN=Condomia, O=TGE Consulting, C=MX' -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 `
  -KeyExportPolicy Exportable -KeyUsage DigitalSignature -NotAfter (Get-Date).AddYears(40) -CertStoreLocation Cert:\CurrentUser\My
try {
  New-Item -ItemType Directory $Carpeta | Out-Null
  $pfx = Join-Path $Carpeta 'condomia.pfx'
  Export-PfxCertificate -Cert $cert -FilePath $pfx -Password (ConvertTo-SecureString $clave -AsPlainText -Force) | Out-Null
  [IO.File]::WriteAllText((Join-Path $Carpeta 'FIRMA_ANDROID.txt'), [Convert]::ToBase64String([IO.File]::ReadAllBytes($pfx)))
  [IO.File]::WriteAllText((Join-Path $Carpeta 'FIRMA_ANDROID_CLAVE.txt'), $clave)
} finally {
  Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey
}
Write-Host "Lista. La carpeta «$Carpeta» tiene dos textos para GitHub y la firma. Guarda una copia privada y no la compartas."
