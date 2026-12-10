function global:Where-Is-It {
    Param(
        [string]$command
    )

    (gcm $command).Path
}

# Unix-style which: prints the path of each program found on PATH.
# -a prints every match, not only the first. For a mise tool the path is its
# shim; `mise which <name>` prints the installed binary.
function global:which {
    Param(
        [switch]$a,
        [Parameter(Mandatory, ValueFromRemainingArguments)]
        [string[]]$Name
    )

    foreach ($program in $Name) {
        $found = @(Get-Command $program -CommandType Application -All -ErrorAction SilentlyContinue)
        if ($found.Count -eq 0) {
            Write-Error "which: no $program in PATH"
            continue
        }
        if ($a) { $found.Source } else { $found[0].Source }
    }
}

set-alias host resolve-dnsname

function global:refresh-path {
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") +
                ";" +
                [System.Environment]::GetEnvironmentVariable("Path","User")
}