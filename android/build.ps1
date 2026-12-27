# Requires Windows PowerShell 7, JDK 21 and Android SDK Build Tools 36.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tools = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0'
$api = Join-Path $env:ANDROID_HOME 'platforms\android-35\android.jar'
$stage = Join-Path $root ('work\apk-' + [guid]::NewGuid().ToString('N'))
$keyDir = Join-Path $root 'work\android-signing'
$destDir = Join-Path $root 'outputs'
$apk = Join-Path $destDir 'board-game.apk'
$store = Join-Path $keyDir 'banbiyori.p12'
$secret = Join-Path $keyDir 'password.dpapi'
function Confirm-BanbiyoriCommand([string]$name) {
    if ($LASTEXITCODE -ne 0) { throw "$name failed with code $LASTEXITCODE" }
}
foreach ($dir in @("$stage\assets", "$stage\classes", "$stage\dex", $keyDir, $destDir)) {
    [void](New-Item -ItemType Directory -Path $dir -Force)
}
foreach ($asset in @('offline.html','cpu-v1.js','review-v1.js','hint-v1.js','favicon.svg','app.webmanifest','apple.png','icon-192.png','icon-512.png','licenses.txt','chess.webp','reversi.webp','gomoku.webp','go.webp','shogi.webp','jigsaw-reef.webp','jigsaw-garden.webp','jigsaw-train.webp')) {
    Copy-Item -LiteralPath "$root\public\$asset" -Destination "$stage\assets"
}
& "$tools\aapt2.exe" compile --dir "$PSScriptRoot\res" -o "$stage\res.zip"
Confirm-BanbiyoriCommand 'aapt2 compile'
& "$tools\aapt2.exe" link -I $api -A "$stage\assets" --manifest "$PSScriptRoot\AndroidManifest.xml" -o "$stage\base.apk" "$stage\res.zip"
Confirm-BanbiyoriCommand 'aapt2 link'
javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options -classpath $api -d "$stage\classes" "$PSScriptRoot\src\jp\banbiyori\game\MainActivity.java"
Confirm-BanbiyoriCommand 'javac'
jar cf "$stage\game.jar" -C "$stage\classes" .
Confirm-BanbiyoriCommand 'jar'
& "$tools\d8.bat" --release --lib $api --min-api 26 --output "$stage\dex" "$stage\game.jar"
Confirm-BanbiyoriCommand 'd8'
jar uf "$stage\base.apk" -C "$stage\dex" classes.dex
Confirm-BanbiyoriCommand 'add dex'
& "$tools\zipalign.exe" -p 4 "$stage\base.apk" "$stage\aligned.apk"
Confirm-BanbiyoriCommand 'zipalign'

# DPAPI binds the secret to the Windows user. Neither file belongs in Git or in the APK.
if (!(Test-Path -LiteralPath $secret)) {
    if (Test-Path -LiteralPath $store) { throw 'Restore the original DPAPI password file before signing updates.' }
    $text = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    ConvertTo-SecureString -String $text -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $secret -NoNewline
    $text = $null
}
$secured = Get-Content -LiteralPath $secret -Raw | ConvertTo-SecureString
$env:BANBIYORI_APK_KEY = [System.Net.NetworkCredential]::new('local', $secured).Password
try {
    if (!(Test-Path -LiteralPath $store)) {
        keytool -genkeypair -noprompt -keystore $store -storetype pkcs12 -storepass:env BANBIYORI_APK_KEY -alias banbiyori -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Banbiyori'
        Confirm-BanbiyoriCommand 'keytool'
    }
    & "$tools\apksigner.bat" sign --ks $store --ks-key-alias banbiyori --ks-pass env:BANBIYORI_APK_KEY --out "$stage\board-game.apk" "$stage\aligned.apk"
    Confirm-BanbiyoriCommand 'sign'
} finally {
    $env:BANBIYORI_APK_KEY = $null
}
& "$tools\apksigner.bat" verify --verbose "$stage\board-game.apk"
Confirm-BanbiyoriCommand 'verify'
Copy-Item -LiteralPath "$stage\board-game.apk" -Destination $apk -Force
Get-Item -LiteralPath $apk | Select-Object FullName,Length
Get-FileHash -LiteralPath $apk -Algorithm SHA256 | Select-Object Hash
