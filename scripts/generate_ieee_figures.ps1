Add-Type -AssemblyName System.Drawing

$outDir = "c:\Users\amang\audio-notes\figures"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-Canvas([int]$w, [int]$h) {
    $bmp = [System.Drawing.Bitmap]::new($w, $h)
    $bmp.SetResolution(300, 300)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear([System.Drawing.Color]::White)
    return @{ Bmp = $bmp; G = $g }
}

function Draw-Arrow($g, $basePen, [float]$x1, [float]$y1, [float]$x2, [float]$y2, [string]$label = "", $font = $null, [float]$lxOffset = 0, [float]$lyOffset = 0) {
    $pen = $basePen.Clone()
    $cap = [System.Drawing.Drawing2D.AdjustableArrowCap]::new(6, 7, $true)
    $pen.CustomEndCap = $cap
    $g.DrawLine($pen, $x1, $y1, $x2, $y2)
    $pen.Dispose()
    if ($label -ne "" -and $null -ne $font) {
        $sf = [System.Drawing.StringFormat]::new()
        $sf.Alignment = [System.Drawing.StringAlignment]::Center
        $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
        $mx = ($x1 + $x2) / 2 + $lxOffset
        $my = ($y1 + $y2) / 2 + $lyOffset
        $sz = $g.MeasureString($label, $font)
        $bgRect = [System.Drawing.RectangleF]::new($mx - $sz.Width / 2 - 4, $my - $sz.Height / 2 - 2, $sz.Width + 8, $sz.Height + 4)
        $g.FillRectangle([System.Drawing.Brushes]::White, $bgRect)
        $g.DrawString($label, $font, [System.Drawing.Brushes]::Black, $mx, $my, $sf)
    }
}

function Draw-Box($g, [float]$x, [float]$y, [float]$w, [float]$h, [float]$hdrH, [string]$title, [string[]]$lines, $hdrColor, $borderColor, $fTitle, $fBody) {
    $rect = [System.Drawing.RectangleF]::new($x, $y, $w, $h)
    $hdrRect = [System.Drawing.RectangleF]::new($x, $y, $w, $hdrH)

    $bgBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(250, 251, 253))
    $hdrBrush = [System.Drawing.SolidBrush]::new($hdrColor)
    $borderPen = [System.Drawing.Pen]::new($borderColor, 2.5)

    $g.FillRectangle($bgBrush, $rect)
    $g.FillRectangle($hdrBrush, $hdrRect)
    $g.DrawRectangle($borderPen, $x, $y, $w, $h)
    $g.DrawLine($borderPen, $x, $y + $hdrH, $x + $w, $y + $hdrH)

    $sfCenter = [System.Drawing.StringFormat]::new()
    $sfCenter.Alignment = [System.Drawing.StringAlignment]::Center
    $sfCenter.LineAlignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString($title, $fTitle, [System.Drawing.Brushes]::White, [System.Drawing.RectangleF]::new($x + 4, $y + 2, $w - 8, $hdrH - 4), $sfCenter)

    $curY = $y + $hdrH + 14
    $stepY = ($h - $hdrH - 20) / [Math]::Max(1, $lines.Count)
    foreach ($ln in $lines) {
        $g.DrawString($ln, $fBody, [System.Drawing.Brushes]::Black, [System.Drawing.RectangleF]::new($x + 14, $curY, $w - 20, $stepY + 6))
        $curY += $stepY
    }
}

# ==============================================================================
# FIGURE 1: 4-TIER ARCHITECTURE DIAGRAM (960 x 580 px -> >= 8 pt at 2940000 EMU)
# ==============================================================================
$c1 = New-Canvas 960 580
$g1 = $c1.G

$fTitle1 = [System.Drawing.Font]::new("Times New Roman", 35, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fBody1  = [System.Drawing.Font]::new("Times New Roman", 33, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$fArrow1 = [System.Drawing.Font]::new("Times New Roman", 33, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)

$navy   = [System.Drawing.Color]::FromArgb(20, 45, 90)
$teal   = [System.Drawing.Color]::FromArgb(15, 76, 92)
$slate  = [System.Drawing.Color]::FromArgb(45, 55, 72)
$dark   = [System.Drawing.Color]::FromArgb(30, 41, 59)

$bw = 408; $bh = 232; $hdrH1 = 54
$xL = 10; $xR = 542
$yT = 12; $yB = 334

# Tier 1: Top Left
Draw-Box $g1 $xL $yT $bw $bh $hdrH1 "Tier 1: Client Edge" @(
    "- Web Audio (48 kHz)",
    "- dBFS & P90/P10 floor",
    "- 120 Hz HPF + PDFjs"
) $navy $navy $fTitle1 $fBody1

# Tier 2: Top Right
Draw-Box $g1 $xR $yT $bw $bh $hdrH1 "Tier 2: Vercel API" @(
    "- Node.js /api/* Gate",
    "- Supabase JWT Auth",
    "- Server Key Isolation"
) $slate $slate $fTitle1 $fBody1

# Tier 4: Bottom Left (Cloud DB)
Draw-Box $g1 $xL $yB $bw $bh $hdrH1 "Tier 4: Supabase DB" @(
    "- PostgreSQL 15 (6 tbls)",
    "- Database-Engine RLS",
    "- 1-hr Signed Audio URL"
) $teal $teal $fTitle1 $fBody1

# Tier 3: Bottom Right (AI & ASR)
Draw-Box $g1 $xR $yB $bw $bh $hdrH1 "Tier 3: AI & ASR" @(
    "- Gemini 3.5 Flash / Lite",
    "- Strict JSON Schema",
    "- Whisper & KK-ASR eval"
) $dark $dark $fTitle1 $fBody1

$arrowPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(30, 30, 30), 3.0)

# T1 -> T2
Draw-Arrow $g1 $arrowPen ($xL + $bw) ($yT + $bh/2) $xR ($yT + $bh/2) "HTTPS" $fArrow1 0 -24
# T2 -> T3
Draw-Arrow $g1 $arrowPen ($xR + $bw/2) ($yT + $bh) ($xR + $bw/2) $yB "JSON" $fArrow1 52 0
# T1 -> T4
Draw-Arrow $g1 $arrowPen ($xL + $bw/2) ($yT + $bh) ($xL + $bw/2) $yB "JWT" $fArrow1 45 0
# T3 -> T4
Draw-Arrow $g1 $arrowPen $xR ($yB + $bh/2) ($xL + $bw) ($yB + $bh/2) "Sync" $fArrow1 0 -24

$c1.Bmp.Save((Join-Path $outDir "fig1_architecture.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$g1.Dispose()
$c1.Bmp.Dispose()

# ==============================================================================
# FIGURE 2: 6-TABLE POSTGRESQL 15 ERD (960 x 620 px -> >= 8 pt at 2940000 EMU)
# ==============================================================================
$c2 = New-Canvas 960 620
$g2 = $c2.G

$fTitle2 = [System.Drawing.Font]::new("Times New Roman", 34, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fBody2  = [System.Drawing.Font]::new("Times New Roman", 33, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$fRel2   = [System.Drawing.Font]::new("Times New Roman", 33, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)

function Draw-Entity($g, [float]$x, [float]$y, [float]$w, [float]$h, [string]$name, [string[]]$cols, $fTitle, $fCol) {
    $hdrH = 48
    $hdrColor = [System.Drawing.Color]::FromArgb(20, 45, 90)
    $borderPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(30, 41, 59), 2.4)

    $g.FillRectangle([System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(248, 250, 252)), $x, $y, $w, $h)
    $g.FillRectangle([System.Drawing.SolidBrush]::new($hdrColor), $x, $y, $w, $hdrH)
    $g.DrawRectangle($borderPen, $x, $y, $w, $h)
    $g.DrawLine($borderPen, $x, $y + $hdrH, $x + $w, $y + $hdrH)

    $sf = [System.Drawing.StringFormat]::new()
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString($name, $fTitle, [System.Drawing.Brushes]::White, [System.Drawing.RectangleF]::new($x + 4, $y + 2, $w - 8, $hdrH - 4), $sf)

    $curY = $y + $hdrH + 10
    $step = ($h - $hdrH - 14) / [Math]::Max(1, $cols.Count)
    foreach ($col in $cols) {
        $g.DrawString($col, $fCol, [System.Drawing.Brushes]::Black, [System.Drawing.RectangleF]::new($x + 12, $curY, $w - 16, $step + 6))
        $curY += $step
    }
}

$ew = 402; $eh = 158
$colL = 10; $colR = 548

# Row 1
Draw-Entity $g2 $colL 12 $ew $eh "auth.users" @(
    "PK id",
    "email, metadata"
) $fTitle2 $fBody2

Draw-Entity $g2 $colR 12 $ew $eh "public.recordings" @(
    "PK id | FK user_id",
    "transcript, study JSON"
) $fTitle2 $fBody2

# Row 2
Draw-Entity $g2 $colL 230 $ew $eh "smart_audio_telemetry" @(
    "PK id | FK rec, user",
    "dBFS, P90/P10, HPF"
) $fTitle2 $fBody2

Draw-Entity $g2 $colR 230 $ew $eh "journey_support_logs" @(
    "PK id | FK rec, user",
    "stage, task_s, SUS"
) $fTitle2 $fBody2

# Row 3
Draw-Entity $g2 $colL 448 $ew $eh "public.flashcards" @(
    "PK id | FK rec_id",
    "term, def, mastered"
) $fTitle2 $fBody2

Draw-Entity $g2 $colR 448 $ew $eh "public.quiz_questions" @(
    "PK id | FK rec_id",
    "question, options[]"
) $fTitle2 $fBody2

$relPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(30, 41, 59), 2.8)
$spineX = 480

# auth.users -> recordings (1:N)
Draw-Arrow $g2 $relPen ($colL + $ew) 91 $colR 91 "1:N" $fRel2 0 -24

# auth.users -> smart_audio_telemetry (RLS)
Draw-Arrow $g2 $relPen ($colL + 160) 170 ($colL + 160) 230 "RLS" $fRel2 44 0

# recordings -> journey_support_logs (1:N)
Draw-Arrow $g2 $relPen ($colR + 240) 170 ($colR + 240) 230 "1:N" $fRel2 42 0

# recordings -> spine -> smart_audio_telemetry
$g2.DrawLine($relPen, $colR, 130, $spineX, 130)
$g2.DrawLine($relPen, $spineX, 130, $spineX, 310)
Draw-Arrow $g2 $relPen $spineX 310 ($colL + $ew) 310 "" $fRel2

# spine continues dashed to flashcards & quiz_questions
$dashPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(51, 65, 85), 2.4)
$dashPen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
$g2.DrawLine($dashPen, $spineX, 310, $spineX, 527)
Draw-Arrow $g2 $relPen $spineX 527 ($colL + $ew) 527 "" $fRel2
Draw-Arrow $g2 $relPen $spineX 527 $colR 527 "" $fRel2

$sfMid = [System.Drawing.StringFormat]::new()
$sfMid.Alignment = [System.Drawing.StringAlignment]::Center
$sfMid.LineAlignment = [System.Drawing.StringAlignment]::Center
$g2.FillRectangle([System.Drawing.Brushes]::White, 424, 388, 112, 34)
$g2.DrawString("CASCADE", $fRel2, [System.Drawing.Brushes]::Black, 480, 405, $sfMid)

$c2.Bmp.Save((Join-Path $outDir "fig2_erd.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$g2.Dispose()
$c2.Bmp.Dispose()

Write-Output "Generated crisp >=8pt figures cleanly in $outDir"
