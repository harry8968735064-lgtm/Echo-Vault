param(
  [Parameter(Mandatory = $true)] [string] $DocumentPath,
  [Parameter(Mandatory = $true)] [string] $FigurePath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

function New-Brush([string] $Color) { return [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($Color)) }
function New-Pen([string] $Color, [float] $Width) { return [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml($Color), $Width) }

$width = 1585
$height = 1000
$bitmap = [System.Drawing.Bitmap]::new($width, $height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
try {
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
  $graphics.Clear([System.Drawing.Color]::White)

  $blue = '#0070B8'
  $lightBlue = '#EAF4FA'
  $green = '#2E8B57'
  $red = '#C43C39'
  $gray = '#6B7280'
  $lightGray = '#D1D5DB'
  $dark = '#1F2937'

  $titleFont = [System.Drawing.Font]::new('Arial', 31, [System.Drawing.FontStyle]::Bold)
  $subtitleFont = [System.Drawing.Font]::new('Arial', 18, [System.Drawing.FontStyle]::Regular)
  $metricFont = [System.Drawing.Font]::new('Arial', 43, [System.Drawing.FontStyle]::Bold)
  $labelFont = [System.Drawing.Font]::new('Arial', 19, [System.Drawing.FontStyle]::Bold)
  $valueFont = [System.Drawing.Font]::new('Arial', 28, [System.Drawing.FontStyle]::Bold)
  $noteFont = [System.Drawing.Font]::new('Arial', 17, [System.Drawing.FontStyle]::Regular)
  try {
    $graphics.DrawString('Automated verification outcome', $titleFont, (New-Brush $blue), 70, 54)
    $graphics.DrawString('Node test suite observed in the local full verification run', $subtitleFont, (New-Brush $gray), 72, 107)
    $graphics.DrawLine((New-Pen $blue 3), 70, 154, 1515, 154)

    $metricsRect = [System.Drawing.RectangleF]::new(70, 192, 1445, 188)
    $graphics.FillRectangle((New-Brush $lightBlue), $metricsRect)
    $graphics.DrawRectangle((New-Pen $blue 2), 70, 192, 1445, 188)
    $graphics.DrawString('27 / 27', $metricFont, (New-Brush $green), 130, 239)
    $graphics.DrawString('checks passed', $labelFont, (New-Brush $dark), 417, 251)
    $graphics.DrawString('100% pass rate', $labelFont, (New-Brush $dark), 750, 231)
    $graphics.DrawString('9.73 s Node duration', $labelFont, (New-Brush $dark), 750, 282)
    $graphics.DrawString('0 failures, skips, or cancellations', $noteFont, (New-Brush $gray), 1115, 263)

    $baseY = 760
    $barWidth = 180
    $bars = @(
      @{ Label = 'PASSED'; Value = 27; Color = $green },
      @{ Label = 'FAILED'; Value = 0; Color = $red },
      @{ Label = 'SKIPPED'; Value = 0; Color = $gray },
      @{ Label = 'CANCELLED'; Value = 0; Color = $gray }
    )
    $startX = 177
    $gap = 160
    $maxHeight = 290
    for ($i = 0; $i -lt $bars.Count; $i++) {
      $bar = $bars[$i]
      $x = $startX + ($i * ($barWidth + $gap))
      $h = if ($bar.Value -gt 0) { $maxHeight } else { 8 }
      $y = $baseY - $h
      $graphics.FillRectangle((New-Brush $bar.Color), $x, $y, $barWidth, $h)
      $graphics.DrawRectangle((New-Pen $bar.Color 2), $x, $y, $barWidth, $h)
      $valueSize = $graphics.MeasureString([string]$bar.Value, $valueFont)
      $graphics.DrawString([string]$bar.Value, $valueFont, (New-Brush $dark), $x + (($barWidth - $valueSize.Width) / 2), $y - 45)
      $labelSize = $graphics.MeasureString($bar.Label, $labelFont)
      $graphics.DrawString($bar.Label, $labelFont, (New-Brush $dark), $x + (($barWidth - $labelSize.Width) / 2), $baseY + 24)
    }
    $graphics.DrawLine((New-Pen $lightGray 2), 120, $baseY + 8, 1465, $baseY + 8)
    $graphics.DrawString('Outcome counts', $noteFont, (New-Brush $gray), 70, 905)
  }
  finally {
    $titleFont.Dispose(); $subtitleFont.Dispose(); $metricFont.Dispose(); $labelFont.Dispose(); $valueFont.Dispose(); $noteFont.Dispose()
  }
  $bitmap.Save($FigurePath, [System.Drawing.Imaging.ImageFormat]::Png)
}
finally {
  $graphics.Dispose()
  $bitmap.Dispose()
}

$archive = [System.IO.Compression.ZipFile]::Open($DocumentPath, [System.IO.Compression.ZipArchiveMode]::Update)
try {
  $documentEntry = $archive.GetEntry('word/document.xml')
  $reader = [System.IO.StreamReader]::new($documentEntry.Open())
  try { $documentXml = $reader.ReadToEnd() } finally { $reader.Dispose() }
  $documentXml = $documentXml.Replace('suite time 8.65 seconds.', 'suite time 9.73 seconds.')
  [void] $documentEntry.Delete()
  $newDocumentEntry = $archive.CreateEntry('word/document.xml', [System.IO.Compression.CompressionLevel]::Optimal)
  $writer = [System.IO.StreamWriter]::new($newDocumentEntry.Open(), [System.Text.UTF8Encoding]::new($false))
  try { $writer.Write($documentXml) } finally { $writer.Dispose() }

  $figureEntry = $archive.GetEntry('word/media/image4.png')
  if ($null -eq $figureEntry) { throw 'Figure 4 media part word/media/image4.png was not found.' }
  [void] $figureEntry.Delete()
  $newFigureEntry = $archive.CreateEntry('word/media/image4.png', [System.IO.Compression.CompressionLevel]::Optimal)
  $input = [System.IO.File]::OpenRead($FigurePath)
  $output = $newFigureEntry.Open()
  try { $input.CopyTo($output) } finally { $output.Dispose(); $input.Dispose() }
}
finally { $archive.Dispose() }

Write-Output "Refreshed Figure 4 in $DocumentPath"
