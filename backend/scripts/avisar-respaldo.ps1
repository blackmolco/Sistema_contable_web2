# Muestra un aviso en pantalla cuando el respaldo diario falla.
Add-Type -AssemblyName System.Windows.Forms
$registro = Join-Path $PSScriptRoot '..\backups\respaldo-diario.log'
$detalle = "El respaldo diario del Sistema Contable NO se completo.`n`n" +
    "Para hacerlo ahora: abre el Programador de tareas, busca 'Respaldo Sistema Contable' y pulsa Ejecutar.`n`n" +
    "Detalle en:`n$((Resolve-Path $registro -ErrorAction SilentlyContinue).Path)"
$ventana = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
[System.Windows.Forms.MessageBox]::Show($ventana, $detalle, 'Respaldo fallido', 'OK', 'Warning') | Out-Null
