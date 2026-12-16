# Point Tern at the repo config folder and link the custom plugins.
# Tern replaces symlinks with plain files, so it reads the repo folder
# through TERN_CONFIG_DIR instead of a linked folder.
# The mise post-dotfiles hook runs this on every bootstrap: keep it safe to repeat.
param(
	[Parameter(Mandatory)][string]$ConfigDir,
	[Parameter(Mandatory)][string]$PluginRoot
)

$ErrorActionPreference = 'Stop'

$ConfigDir = [IO.Path]::GetFullPath($ConfigDir)
$PluginRoot = [IO.Path]::GetFullPath($PluginRoot)

if ([Environment]::GetEnvironmentVariable('TERN_CONFIG_DIR', 'User') -ne $ConfigDir) {
	[Environment]::SetEnvironmentVariable('TERN_CONFIG_DIR', $ConfigDir, 'User')
	Write-Host "tern: set TERN_CONFIG_DIR to $ConfigDir (restart Tern to use it)"
}
$env:TERN_CONFIG_DIR = $ConfigDir

# tern.com is the console launcher. PowerShell does not wait for tern.exe,
# the GUI build, so its exit code and output arrive too late to check.
$tern = Get-Command tern.com -ErrorAction SilentlyContinue
if (-not $tern) {
	Write-Warning 'tern: tern.com not found; skipped plugin links'
	return
}

$pluginDir = Join-Path $ConfigDir 'plugins'
foreach ($plugin in Get-ChildItem -Directory $PluginRoot) {
	$manifest = Join-Path $plugin.FullName 'plugin.toml'
	if (-not (Test-Path $manifest)) { continue }

	$id = (Select-String -Path $manifest -Pattern '^id\s*=\s*"([^"]+)"' |
		Select-Object -First 1).Matches.Groups[1].Value
	$link = Join-Path $pluginDir "$id.path"
	if ((Test-Path $link) -and
		([IO.Path]::GetFullPath((Get-Content -Raw $link).Trim()) -eq $plugin.FullName)) {
		continue
	}
	if (Test-Path $link) { Remove-Item $link }

	& $tern.Source plugin link $plugin.FullName
	if ($LASTEXITCODE -ne 0 -or -not (Test-Path $link)) { throw "tern: linking $id failed" }
}
