param(
  [Parameter(Mandatory = $true)] [string] $InputPath,
  [Parameter(Mandatory = $true)] [string] $OutputPdf
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $document = $word.Documents.Open($InputPath, $false, $true)
  try {
    $document.ExportAsFixedFormat($OutputPdf, 17)
  }
  finally {
    $document.Close($false)
  }
}
finally {
  $word.Quit()
}
