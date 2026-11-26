# Sends the same request the app's "Test connection" makes, from this PC, and times it.
# Your key is typed in hidden, kept only in memory, and never printed or saved.
#
# Run from the project folder:
#   powershell -ExecutionPolicy Bypass -File scripts\test-gemini.ps1

$secure = Read-Host -Prompt 'Paste your Gemini API key (hidden)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$key = ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)) -replace '\s', ''
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

$tmp = New-TemporaryFile
'{"model":"gemini-3.8-flash","input":"Reply with the single word OK.","store":false,"generation_config":{"thinking_level":"low","max_output_tokens":256}}' |
  Set-Content -Path $tmp -Encoding ascii -NoNewline

$hdr = New-TemporaryFile
"x-goog-api-key: $key" | Set-Content -Path $hdr -Encoding ascii   # header file keeps the key off the command line
$key = $null

Write-Host "`nKey length: $((Get-Content $hdr -Raw).Trim().Length - 16) characters. Sending request (up to 120 s)..."
& curl.exe -s -m 120 -X POST 'https://generativelanguage.googleapis.com/v1beta/interactions' `
  -H 'Content-Type: application/json' -H 'Api-Revision: 2026-05-20' -H "@$hdr" `
  --data-binary "@$tmp" -w "`n---`nHTTP %{http_code}   total time %{time_total} s   (connect %{time_connect} s, first byte %{time_starttransfer} s)`n"
if ($LASTEXITCODE -ne 0) { Write-Host "curl exit code $LASTEXITCODE (28 = timed out, 6/7 = could not connect)" }

Remove-Item $tmp, $hdr -Force
Write-Host "`nCopy everything above this line to the chat (the key is not in it)."
