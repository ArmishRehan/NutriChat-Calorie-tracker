# Tries several variants of a Gemini request to find out which part hangs.
# Your key is typed in hidden, kept only in a temp header file during the run, and never printed.
#
#   powershell -ExecutionPolicy Bypass -File scripts\diagnose-gemini.ps1

$secure = Read-Host -Prompt 'Paste your Gemini API key (hidden)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$key = ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)) -replace '\s', ''
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
$prefix = if ($key.Length -ge 3) { $key.Substring(0, 3) } else { '?' }
$hdr = New-TemporaryFile
"x-goog-api-key: $key" | Set-Content -Path $hdr -Encoding ascii
Write-Host "Key length $($key.Length), starts with '$prefix'"
$key = $null

$base = 'https://generativelanguage.googleapis.com'
$tests = @(
  @{ name = '1. List models (no AI call)'; method = 'GET'; url = "$base/v1beta/models?pageSize=200"; body = $null; rev = $false },
  @{ name = '2. generateContent  gemini-3.8-flash'; method = 'POST'; url = "$base/v1beta/models/gemini-3.8-flash:generateContent"; body = '{"contents":[{"parts":[{"text":"Reply with OK"}]}]}'; rev = $false },
  @{ name = '3. Interactions, no Api-Revision, no store'; method = 'POST'; url = "$base/v1beta/interactions"; body = '{"model":"gemini-3.8-flash","input":"Reply with OK"}'; rev = $false },
  @{ name = '4. Interactions + Api-Revision, no store'; method = 'POST'; url = "$base/v1beta/interactions"; body = '{"model":"gemini-3.8-flash","input":"Reply with OK"}'; rev = $true },
  @{ name = '5. Interactions + store:false (what the app sends)'; method = 'POST'; url = "$base/v1beta/interactions"; body = '{"model":"gemini-3.8-flash","input":"Reply with OK","store":false}'; rev = $true },
  @{ name = '6. generateContent  gemini-3.5-flash-lite'; method = 'POST'; url = "$base/v1beta/models/gemini-3.5-flash-lite:generateContent"; body = '{"contents":[{"parts":[{"text":"Reply with OK"}]}]}'; rev = $false }
)

foreach ($t in $tests) {
  Write-Host "`n=== $($t.name)"
  $args = @('-s', '-m', '40', '-X', $t.method, $t.url, '-H', "@$hdr", '-H', 'Content-Type: application/json',
            '-w', "`n[HTTP %{http_code}, %{time_total} s]")
  if ($t.rev) { $args += @('-H', 'Api-Revision: 2026-05-20') }
  $bodyFile = $null
  if ($t.body) {
    $bodyFile = New-TemporaryFile
    $t.body | Set-Content -Path $bodyFile -Encoding ascii -NoNewline
    $args += @('--data-binary', "@$bodyFile")
  }
  $out = & curl.exe @args
  $code = $LASTEXITCODE
  $text = ($out -join "`n")
  if ($t.name.StartsWith('1.')) {
    # Only show whether the flash models are listed, not the whole catalogue.
    $names = [regex]::Matches($text, '"name":\s*"models/([^"]+)"') | ForEach-Object { $_.Groups[1].Value }
    $flash = $names | Where-Object { $_ -match 'flash' } | Select-Object -First 12
    Write-Host "Models visible: $($names.Count). Flash models: $($flash -join ', ')"
    Write-Host ($text -split "`n" | Select-Object -Last 1)
    if ($names.Count -eq 0) { Write-Host ($text.Substring(0, [Math]::Min(500, $text.Length))) }
  } else {
    Write-Host ($text.Substring(0, [Math]::Min(600, $text.Length)))
  }
  if ($code -eq 28) { Write-Host '(timed out after 40 s)' } elseif ($code -ne 0) { Write-Host "(curl exit code $code)" }
  if ($bodyFile) { Remove-Item $bodyFile -Force }
}

Remove-Item $hdr -Force
Write-Host "`nDone. Copy everything from 'Key length' down to the chat (the key itself is not shown)."
