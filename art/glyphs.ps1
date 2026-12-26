# Rasterize Japanese labels for the hand-modelled shogi pieces.
Add-Type -AssemblyName System.Drawing
$chars = '王将金飛車角行歩兵桂馬玉龍銀香'
$image = [System.Drawing.Bitmap]::new(256 * $chars.Length, 256)
$g = [System.Drawing.Graphics]::FromImage($image)
$g.Clear([System.Drawing.Color]::Black)
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$font = [System.Drawing.Font]::new('Yu Mincho',235,[System.Drawing.FontStyle]::Bold,[System.Drawing.GraphicsUnit]::Pixel)
$format = [System.Drawing.StringFormat]::new()
$format.Alignment = [System.Drawing.StringAlignment]::Center
$format.LineAlignment = [System.Drawing.StringAlignment]::Center
for ($i=0; $i -lt $chars.Length; $i++) {
  $g.DrawString([string]$chars[$i],$font,[System.Drawing.Brushes]::White,[System.Drawing.PointF]::new(128+256*$i,139),$format)
}
$image.Save((Join-Path (Get-Location) 'work/glyphs.png'),[System.Drawing.Imaging.ImageFormat]::Png)
$format.Dispose()
$font.Dispose()
$g.Dispose()
$image.Dispose()

