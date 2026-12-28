Add-Type -AssemblyName System.Drawing

$iconDir = Join-Path (Split-Path -Parent $PSScriptRoot) "icons"

function New-Icon([int]$size, [string]$name) {
    $bitmap = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.ColorTranslator]::FromHtml("#e9e8e2"))
    $g.ScaleTransform($size / 512.0, $size / 512.0)

    $ink = [System.Drawing.ColorTranslator]::FromHtml("#1c1d22")
    $indigo = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#223a70"))
    $white = [System.Drawing.Brushes]::White
    $pen = New-Object System.Drawing.Pen $ink, 10

    # cover
    $g.FillRectangle($white, 132, 72, 248, 368)
    $g.DrawRectangle($pen, 132, 72, 248, 368)
    # vertical title slip
    $g.DrawRectangle($pen, 290, 108, 54, 156)
    # obi band
    $g.FillRectangle($indigo, 127, 296, 258, 108)
    $g.FillRectangle($white, 166, 328, 180, 14)
    $g.FillRectangle($white, 166, 360, 116, 14)

    $g.Dispose()
    $bitmap.Save((Join-Path $iconDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
    $bitmap.Dispose()
}

New-Icon 192 "icon-192.png"
New-Icon 512 "icon-512.png"
New-Icon 180 "apple-touch-icon.png"
