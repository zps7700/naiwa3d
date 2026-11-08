param([string]$src, [string]$dst, [int]$x, [int]$y, [int]$w, [int]$h, [int]$scale = 3)
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile($src)
$rect = New-Object System.Drawing.Rectangle -ArgumentList $x, $y, $w, $h
$crop = New-Object System.Drawing.Bitmap -ArgumentList ($w * $scale), ($h * $scale)
$g = [System.Drawing.Graphics]::FromImage($crop)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$dest = New-Object System.Drawing.Rectangle -ArgumentList 0, 0, ($w * $scale), ($h * $scale)
$g.DrawImage($img, $dest, $rect, [System.Drawing.GraphicsUnit]::Pixel)
$crop.Save($dst, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $img.Dispose(); $crop.Dispose()
Write-Output "cropped"
