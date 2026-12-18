param(
  [Parameter(Mandatory = $true)] [string] $SourcePath,
  [Parameter(Mandatory = $true)] [string] $OutputPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.IO.Compression.FileSystem

Copy-Item -LiteralPath $SourcePath -Destination $OutputPath -Force

function Read-ZipEntryText {
  param([string] $Path, [string] $EntryName)
  $archive = [System.IO.Compression.ZipFile]::OpenRead($Path)
  try {
    $entry = $archive.GetEntry($EntryName)
    if ($null -eq $entry) { throw "Missing DOCX part: $EntryName" }
    $reader = [System.IO.StreamReader]::new($entry.Open())
    try { return $reader.ReadToEnd() } finally { $reader.Dispose() }
  }
  finally { $archive.Dispose() }
}

function Get-ParagraphText {
  param([System.Xml.XmlElement] $Paragraph, [System.Xml.XmlNamespaceManager] $Ns)
  return (($Paragraph.SelectNodes('.//w:t', $Ns) | ForEach-Object { $_.InnerText }) -join '')
}

function Set-ParagraphText {
  param(
    [System.Xml.XmlElement] $Paragraph,
    [string] $Text,
    [System.Xml.XmlNamespaceManager] $Ns,
    [System.Xml.XmlDocument] $Document
  )
  $paragraphProperties = $Paragraph.SelectSingleNode('./w:pPr', $Ns)
  $runProperties = $Paragraph.SelectSingleNode('./w:r/w:rPr', $Ns)
  $children = @($Paragraph.ChildNodes)
  foreach ($child in $children) {
    if ($child -ne $paragraphProperties) { [void] $Paragraph.RemoveChild($child) }
  }

  $run = $Document.CreateElement('w', 'r', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main')
  if ($null -ne $runProperties) { [void] $run.AppendChild($runProperties.CloneNode($true)) }
  $textNode = $Document.CreateElement('w', 't', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main')
  $textNode.SetAttribute('xml:space', 'preserve')
  $textNode.InnerText = $Text
  [void] $run.AppendChild($textNode)
  [void] $Paragraph.AppendChild($run)
}

$documentXml = Read-ZipEntryText -Path $OutputPath -EntryName 'word/document.xml'
$document = New-Object System.Xml.XmlDocument
$document.PreserveWhitespace = $true
$document.LoadXml($documentXml)
$ns = New-Object System.Xml.XmlNamespaceManager($document.NameTable)
$ns.AddNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main')

$updates = [ordered]@{
  'The repository includes repeatable checks for the Node API' = 'The repository provides a repeatable local verification sequence that builds the frontend, runs Node API, email, dashboard, and countdown checks, and then runs the Python compatibility API and local AI-service test suites. Tests use temporary databases and replace external AI and email integrations with controlled fakes whenever those integrations are outside the case being examined. This keeps the results predictable and prevents a test run from sending real email or accessing a working archive. Table 6 groups the principal verification areas.'
  'A local execution of the repeatable Node test command completed 27 checks' = 'A local execution of node scripts/test-all.mjs completed the production frontend build and all configured automated checks. The Node suite passed 27 tests with no failures, skips, cancellations, or todos in 9.73 s. The Python compatibility API suite passed 36 tests in 5.22 s, and the AI-service suite passed 18 tests in 2.03 s. The Vite production build completed after TypeScript checking in 1.21 s. In total, 81 automated tests and one production build completed successfully.'
  'Fig. 4 summarizes the outcome: all 27 checks passed' = 'The results provide evidence across four maintained test layers: a TypeScript and Vite production build; Node checks for authorization, persistence, locking, media handling, notifications, email behavior, request limits, countdowns, and dashboard calculations; Python compatibility API checks using isolated temporary SQLite data; and deterministic AI-service checks that do not download a model. Figure 4 reports the Node subset, where all 27 checks passed. These results demonstrate functional verification under the project test environment. They are not a throughput benchmark, usability study, independent security audit, or measure of end-to-end user privacy.'
  'FIGURE 4.  Automated verification outcome of the local Node test run' = 'FIGURE 4.  Node test suite outcome from the local verification run: (a) pass rate and (b) outcome counts.'
  'Fig. 5 ranks the executed checks by functional group' = 'For the Node subset, Fig. 5 ranks the executed checks by functional group and adds a cumulative-share line. Time and dashboard calculations account for 15 of the 27 checks (55.6 %) because the interface derives countdown, upcoming-unlock, and mood-series values from several boundary conditions. Adding the five AI and request-limit checks brings the cumulative share to about 74 %, and the remaining access, media-lifecycle, and notification checks complete the suite.'
  'FIGURE 5.  Pareto view of the 27 passing checks by functional group' = 'FIGURE 5.  Pareto view of the Node suite 27 passing checks by functional group: bars show counts, the line shows cumulative share.'
}

$paragraphs = $document.SelectNodes('//w:body/w:p', $ns)
$matched = New-Object System.Collections.Generic.HashSet[string]
foreach ($paragraph in $paragraphs) {
  $currentText = Get-ParagraphText -Paragraph $paragraph -Ns $ns
  foreach ($prefix in $updates.Keys) {
    if ($currentText.StartsWith($prefix, [System.StringComparison]::Ordinal)) {
      Set-ParagraphText -Paragraph $paragraph -Text $updates[$prefix] -Ns $ns -Document $document
      [void] $matched.Add($prefix)
      break
    }
  }
}

if ($matched.Count -ne $updates.Count) {
  $missing = $updates.Keys | Where-Object { -not $matched.Contains($_) }
  throw ('Expected paper text was not found: ' + ($missing -join '; '))
}

$archive = [System.IO.Compression.ZipFile]::Open($OutputPath, [System.IO.Compression.ZipArchiveMode]::Update)
try {
  $entry = $archive.GetEntry('word/document.xml')
  [void] $entry.Delete()
  $newEntry = $archive.CreateEntry('word/document.xml', [System.IO.Compression.CompressionLevel]::Optimal)
  $writer = [System.IO.StreamWriter]::new($newEntry.Open(), [System.Text.UTF8Encoding]::new($false))
  try { $document.Save($writer) } finally { $writer.Dispose() }
}
finally { $archive.Dispose() }

Write-Output "Updated $OutputPath"
