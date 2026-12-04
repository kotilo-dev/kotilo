# winget manifests

Manifests for submitting Kotilo Desktop to the Windows Package Manager community repository
([microsoft/winget-pkgs](https://github.com/microsoft/winget-pkgs)). The folder layout under `manifests/`
mirrors that repository, so a version folder can be copied into a fork as is.

Package identifier: `Kotilo.Desktop` (install with `winget install Kotilo.Desktop`).

## New version

1. Copy the latest version folder and rename it to the new version.
2. In all three files, change `PackageVersion`; in the installer file also `ReleaseDate`, both
   `InstallerUrl`s and both `InstallerSha256` values (`Get-FileHash <installer> -Algorithm SHA256`);
   in the locale file `ReleaseNotesUrl`.
3. `winget validate --manifest packaging/winget/manifests/k/Kotilo/Desktop/<version>`
4. Optional local install test (needs `winget settings --enable LocalManifestFiles` once, as admin):
   `winget install --manifest packaging/winget/manifests/k/Kotilo/Desktop/<version>`
5. Open a pull request to microsoft/winget-pkgs with the folder under `manifests/k/Kotilo/Desktop/`.

Notes: the installer is a per-user NSIS installer (`Scope: user`, silent with `/S`, which winget passes for
`nullsoft`). `ProductCode` is the uninstall registry key name (`HKCU\...\Uninstall\Kotilo`). In-app updates
also keep the installed version in step with winget, since both run the same installer.
