<#
.SYNOPSIS
  Builds the Windows installers on this machine, Authenticode-signed with the Certum cloud
  certificate, and replaces the unsigned Windows assets of the tag's draft GitHub release.

.DESCRIPTION
  Local signing path (D-084). Certum's SimplySign cloud key is unlocked from the SimplySign Desktop
  app with a code from the phone, so signing does not run in CI. The `v*` tag still runs
  release.yml as before (all platforms, unsigned Windows installers, latest.json, draft release);
  this script then, on the tagged commit:

    1. checks: clean tree at the tag, draft release with Windows assets, the code-signing
       certificate in the user store (SimplySign Desktop logged in), the updater key, and a canary
       signature so a locked SimplySign session fails before the long build;
    2. runs `release.ps1 -Arch <arch> -Sign` per architecture: the hub sidecar and its native files
       are signed before bundling, Tauri's signCommand (sign.ps1) signs the app exe, the bundled
       sidecars, the uninstaller and the installer, and the updater `.sig` is made from the signed
       installer;
    3. verifies every signed file (valid signature, our certificate, timestamp present) and that
       each `.sig` was made with the key whose public half is in tauri.conf.json;
    4. uploads the installers, their `.sig` files and the standalone docs CLI over the draft's
       unsigned copies and patches the Windows entries of latest.json with the new signatures.

  Publishing the draft stays a manual step. Nothing is uploaded with -NoUpload; such a dry run
  only warns when HEAD is not the tag or the tree is not clean, and builds the current tree.

  Prerequisites (besides those of release.ps1):
    - SimplySign Desktop installed and logged in (the certificate shows up in Cert:\CurrentUser\My).
    - The updater private key: TAURI_SIGNING_PRIVATE_KEY, or the file -UpdaterKeyPath
      (default ~\.tauri\<exePrefix>.key). Its password: TAURI_SIGNING_PRIVATE_KEY_PASSWORD, or
      asked for (Enter for none).
    - ARM64: LLVM/clang (`winget install LLVM.LLVM`); release.ps1 adds the Rust target itself.
    - 7-Zip (`winget install 7zip.7zip`), to unpack each installer and check every file in it.
    - GitHub CLI logged in with write access to the repository.

.EXAMPLE
  ./scripts/release-windows-signed.ps1
  ./scripts/release-windows-signed.ps1 -Arch x64 -NoUpload
#>
#requires -Version 7
param(
    [string] $Tag,
    [ValidateSet('x64', 'arm64')]
    [string[]] $Arch = @('x64', 'arm64'),
    [string] $Thumbprint,
    [string] $UpdaterKeyPath,
    [switch] $NoUpload
)

$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$tauriDir = Join-Path $root 'apps\desktop\src-tauri'
$brand = Get-Content (Join-Path $root 'brand.json') -Raw | ConvertFrom-Json
$tauriConf = Get-Content (Join-Path $tauriDir 'tauri.conf.json') -Raw | ConvertFrom-Json
$prefix = $brand.exePrefix
$version = $tauriConf.version
if (-not $Tag) { $Tag = "v$version" }
$cargoTarget = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $root 'target' }
$codeSigningOid = '1.3.6.1.5.5.7.3.3'

function Write-Step([string] $Text) { Write-Host "==> $Text" -ForegroundColor Cyan }

function Invoke-Checked([string] $Step, [scriptblock] $Command) {
    $global:LASTEXITCODE = 0
    $out = & $Command
    if ($LASTEXITCODE -ne 0) { throw "$Step failed (exit code $LASTEXITCODE)" }
    $out
}

# Minisign key id: bytes 2..9 of the base64 payload on the second line (public key and signature
# alike). Tauri stores both base64-encoded once more.
function Get-MinisignKeyId([string] $TauriBase64) {
    $text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($TauriBase64.Trim()))
    $payload = ($text -split "`n" | Where-Object { $_ -and $_ -notmatch '^(untrusted|trusted) comment:' } | Select-Object -First 1).Trim()
    $bytes = [Convert]::FromBase64String($payload)
    ($bytes[2..9] | ForEach-Object { $_.ToString('X2') }) -join ''
}

function Test-OurSignature([string] $File, [string] $ExpectedThumbprint) {
    if (-not (Test-Path -LiteralPath $File)) { throw "verify: file not found: $File" }
    $sig = Get-AuthenticodeSignature -LiteralPath $File
    if ($sig.Status -ne 'Valid') { throw "verify: $File signature is $($sig.Status): $($sig.StatusMessage)" }
    if ($sig.SignerCertificate.Thumbprint -ne $ExpectedThumbprint) {
        throw "verify: $File is signed by $($sig.SignerCertificate.Subject), not by the release certificate"
    }
    if (-not $sig.TimeStamperCertificate) { throw "verify: $File has no timestamp" }
    Write-Host "  ok  $File"
}

# Secrets this script puts into the environment are removed again at the end, also when it is
# run in the current session (`./scripts/...`) or fails half way.
$envSet = [Collections.Generic.List[string]]::new()
Push-Location $root
try {
    # --- 1. Checks --------------------------------------------------------------------------------
    Write-Step "checks for $Tag ($($Arch -join ', '))"

    if ($Tag -ne "v$version") { throw "tag $Tag does not match tauri.conf.json version $version" }
    # A dry run (-NoUpload) may build the current tree, e.g. to try the signing path before the next
    # tag exists; what gets uploaded must match the tag exactly.
    function Assert-ReleaseTree([string] $Problem) {
        if ($NoUpload) { Write-Warning "$Problem (dry run: building the current tree)" } else { throw $Problem }
    }
    $tagCommit = Invoke-Checked 'git rev-parse tag' { git -C $root rev-parse "$Tag^{commit}" }
    $head = Invoke-Checked 'git rev-parse HEAD' { git -C $root rev-parse HEAD }
    if ($tagCommit -ne $head) { Assert-ReleaseTree "HEAD ($head) is not the commit of $Tag ($tagCommit); run: git checkout $Tag" }
    # Changed tracked files, and untracked files where the build picks them up (release.ps1 copies
    # adapters/ wholesale, the hub csproj globs *.cs); untracked notes elsewhere do not matter.
    $dirty = @(Invoke-Checked 'git status' { git -C $root status --porcelain } | Where-Object {
            $_ -notlike '`?`? *' -or $_ -match '^\?\? (adapters|hub|apps|crates|schema|scripts)/'
        })
    if ($dirty) { Assert-ReleaseTree "working tree differs from the tag; a signed release must match it exactly:`n$($dirty -join "`n")" }

    if (-not $NoUpload) {
        $release = Invoke-Checked 'gh release view' { gh release view $Tag --json isDraft,assets } | ConvertFrom-Json
        if (-not $release.isDraft) { throw "release $Tag is already published; signed assets go into the draft before publishing" }
        $names = @($release.assets | ForEach-Object name)
        foreach ($a in $Arch) {
            if (-not ($names | Where-Object { $_ -like "*_$($version)_$a-setup.exe" })) {
                throw "draft $Tag has no $a installer yet; wait for the Release workflow to finish"
            }
        }
        if ($names -notcontains 'latest.json') { throw "draft $Tag has no latest.json (was the updater key secret missing in CI?)" }
    }

    $sevenZip = (Get-Command 7z -ErrorAction SilentlyContinue).Source
    if (-not $sevenZip) { $sevenZip = Join-Path $env:ProgramFiles '7-Zip\7z.exe' }
    if (-not (Test-Path $sevenZip)) { throw "7-Zip is needed to check the files inside the installers: winget install 7zip.7zip" }

    if ($Arch -contains 'arm64' -and -not (Get-Command clang -ErrorAction SilentlyContinue) -and
        -not (Test-Path (Join-Path $env:ProgramFiles 'LLVM\bin\clang.exe'))) {
        throw "ARM64 build needs LLVM/clang: winget install LLVM.LLVM (or run with -Arch x64)"
    }
    $llvmBin = Join-Path $env:ProgramFiles 'LLVM\bin'
    if ((Test-Path $llvmBin) -and ($env:PATH -notlike "*$llvmBin*")) { $env:PATH = "$llvmBin;$env:PATH" }

    if (-not $Thumbprint) { $Thumbprint = $env:AGENTHUB_SIGN_THUMBPRINT }
    if (-not $Thumbprint) {
        $now = Get-Date
        $certs = @(Get-ChildItem Cert:\CurrentUser\My | Where-Object {
                $_.HasPrivateKey -and $_.NotAfter -gt $now -and $_.NotBefore -le $now -and
                ($_.EnhancedKeyUsageList | Where-Object { $_.ObjectId -eq $codeSigningOid }) -and
                $_.Subject -like '*Open Source Developer*'
            })
        if ($certs.Count -eq 0) {
            throw "no valid code-signing certificate in Cert:\CurrentUser\My; is SimplySign Desktop running and logged in?"
        }
        if ($certs.Count -gt 1) {
            throw "several code-signing certificates found; pass -Thumbprint:`n$(($certs | ForEach-Object { "$($_.Thumbprint)  $($_.Subject)  until $($_.NotAfter)" }) -join "`n")"
        }
        $Thumbprint = $certs[0].Thumbprint
    }
    # certmgr copies thumbprints with invisible marks (U+200E); keep only hex digits.
    $Thumbprint = $Thumbprint.ToUpperInvariant() -replace '[^0-9A-F]', ''
    $cert = Get-Item "Cert:\CurrentUser\My\$Thumbprint" -ErrorAction SilentlyContinue
    if (-not $cert) { throw "certificate $Thumbprint not found in Cert:\CurrentUser\My" }
    Write-Host "  certificate: $($cert.Subject), valid until $($cert.NotAfter)"

    if ([string]::IsNullOrWhiteSpace($env:TAURI_SIGNING_PRIVATE_KEY)) {
        if (-not $UpdaterKeyPath) { $UpdaterKeyPath = Join-Path $HOME ".tauri\$prefix.key" }
        if (-not (Test-Path $UpdaterKeyPath)) { throw "updater key not found: $UpdaterKeyPath (set TAURI_SIGNING_PRIVATE_KEY or -UpdaterKeyPath)" }
        $env:TAURI_SIGNING_PRIVATE_KEY = (Get-Content $UpdaterKeyPath -Raw).Trim()
        $envSet.Add('TAURI_SIGNING_PRIVATE_KEY')
    }
    if ($null -eq $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {
        $secure = Read-Host -AsSecureString 'Updater key password (Enter for none)'
        $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [Net.NetworkCredential]::new('', $secure).Password
        $envSet.Add('TAURI_SIGNING_PRIVATE_KEY_PASSWORD')
    }
    $expectedKeyId = Get-MinisignKeyId $tauriConf.plugins.updater.pubkey

    if ($env:AGENTHUB_SIGN_THUMBPRINT -ne $Thumbprint) {
        $env:AGENTHUB_SIGN_THUMBPRINT = $Thumbprint
        $envSet.Add('AGENTHUB_SIGN_THUMBPRINT')
    }
    if (-not $env:AGENTHUB_SIGN_TIMESTAMP_URL) {
        $env:AGENTHUB_SIGN_TIMESTAMP_URL = 'http://time.certum.pl'
        $envSet.Add('AGENTHUB_SIGN_TIMESTAMP_URL')
    }
    $signScript = Join-Path $root 'scripts\sign.ps1'

    # Canary: one signature on a throwaway copy, so a logged-out SimplySign session or a broken chain
    # shows up now and not after the hub and Rust builds.
    Write-Step 'canary signature (SimplySign may ask for the code from your phone)'
    $canaryDir = Join-Path ([IO.Path]::GetTempPath()) "$prefix-sign-canary"
    New-Item -ItemType Directory -Force $canaryDir | Out-Null
    # A script of our own, not a copy of a system binary (re-signing those looks like masquerading
    # to endpoint security tools).
    $canary = Join-Path $canaryDir 'canary.ps1'
    [IO.File]::WriteAllText($canary, "# $prefix signing canary $(Get-Date -Format o)`r`n")
    & $signScript $canary
    Test-OurSignature $canary $Thumbprint
    Remove-Item $canaryDir -Recurse -Force

    # --- 2./3. Build and verify per architecture ---------------------------------------------------
    $uploads = @()
    $windowsSigs = @{}
    foreach ($a in $Arch) {
        $triple = if ($a -eq 'x64') { 'x86_64-pc-windows-msvc' } else { 'aarch64-pc-windows-msvc' }
        Write-Step "build $a (signed)"
        & (Join-Path $root 'scripts\release.ps1') -Arch $a -Sign

        Write-Step "verify $a"
        $artifacts = Join-Path $root "target\release-artifacts\$a"
        $installer = Get-ChildItem $artifacts -File -Filter "*_$($version)_$a-setup.exe" | Select-Object -First 1
        if (-not $installer) { throw "verify: no $a installer in $artifacts" }
        $docsAsset = Join-Path $artifacts "$prefix-docs-$version-$triple.exe"
        foreach ($f in @($installer.FullName, $docsAsset)) { Test-OurSignature $f $Thumbprint }

        # What ships is what counts: Tauri signs copies (the app exe in the cargo release dir stays
        # unsigned), so unpack the installer and check every exe/dll in it, NSIS plugins included.
        # ConPTY is Microsoft-signed and shipped as is.
        $unpacked = Join-Path ([IO.Path]::GetTempPath()) "$prefix-verify-$a"
        Remove-Item $unpacked -Recurse -Force -ErrorAction SilentlyContinue
        Invoke-Checked "unpack $($installer.Name)" { & $sevenZip x -y -bso0 -bsp0 "-o$unpacked" $installer.FullName }
        $packed = @(Get-ChildItem $unpacked -Recurse -File -Include *.exe, *.dll)
        foreach ($name in @("$prefix.exe", 'uninstall.exe') + @('hook', 'docs', 'statusline', 'cli', 'hub' | ForEach-Object { "$prefix-$_.exe" })) {
            if (-not ($packed | Where-Object Name -eq $name)) { throw "verify: $name is missing from $($installer.Name)" }
        }
        foreach ($f in $packed) {
            if ($f.FullName -like "$unpacked\conpty\*") {
                $sig = Get-AuthenticodeSignature -LiteralPath $f.FullName
                if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN=Microsoft Corporation,') {
                    throw "verify: $($f.FullName) should carry Microsoft's signature, has $($sig.Status) $($sig.SignerCertificate.Subject)"
                }
                Write-Host "  ok  $($f.FullName) (Microsoft)"
            } else {
                Test-OurSignature $f.FullName $Thumbprint
            }
        }
        Write-Host "  $($packed.Count) files in $($installer.Name) checked"
        Remove-Item $unpacked -Recurse -Force

        $sigFile = "$($installer.FullName).sig"
        if (-not (Test-Path $sigFile)) { throw "verify: updater signature missing: $sigFile" }
        $sig = (Get-Content $sigFile -Raw).Trim()
        $keyId = Get-MinisignKeyId $sig
        if ($keyId -ne $expectedKeyId) {
            throw "verify: $sigFile was made with key $keyId, but tauri.conf.json trusts $expectedKeyId; wrong updater key"
        }
        Write-Host "  ok  $sigFile (updater key $keyId)"

        $windowsSigs[$(if ($a -eq 'x64') { 'windows-x86_64' } else { 'windows-aarch64' })] = @{ name = $installer.Name; signature = $sig }
        $uploads += @($installer.FullName, $sigFile, $docsAsset)
    }
    # The updater key is not needed past the builds; keep it away from gh.
    foreach ($name in @('TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD')) {
        if ($envSet.Contains($name)) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
    }

    # --- 4. Upload ----------------------------------------------------------------------------------
    if ($NoUpload) {
        Write-Step 'done (-NoUpload): signed files are in target\release-artifacts\'
        $uploads | ForEach-Object { Write-Host "  $_" }
        return
    }

    Write-Step "upload to draft $Tag"
    $work = Join-Path $root 'target\release-signed-upload'
    if (Test-Path $work) { Remove-Item $work -Recurse -Force }
    New-Item -ItemType Directory -Force $work | Out-Null
    # Same naming as release.yml: GitHub turns spaces in asset names into dots.
    $files = foreach ($f in $uploads) {
        $dest = Join-Path $work ((Split-Path $f -Leaf) -replace ' ', '.')
        Copy-Item $f $dest -Force
        $dest
    }

    Invoke-Checked 'gh release download latest.json' { gh release download $Tag --pattern latest.json --dir $work --clobber }
    $latestPath = Join-Path $work 'latest.json'
    $latest = Get-Content $latestPath -Raw | ConvertFrom-Json
    foreach ($key in $windowsSigs.Keys) {
        $entry = $latest.platforms.$key
        if (-not $entry) { throw "latest.json has no $key entry" }
        $assetName = $windowsSigs[$key].name -replace ' ', '.'
        if ($entry.url -notlike "*/$assetName") { throw "latest.json $key points at $($entry.url), expected .../$assetName" }
        $entry.signature = $windowsSigs[$key].signature
    }
    [IO.File]::WriteAllText($latestPath, ($latest | ConvertTo-Json -Depth 5))

    Invoke-Checked 'gh release upload' { gh release upload $Tag @files $latestPath --clobber }

    Write-Step "done: $Tag draft now has the signed Windows installers"
    Write-Host "  Check the draft, then publish it: gh release edit $Tag --draft=false"
} finally {
    foreach ($name in $envSet) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
    Pop-Location
}
