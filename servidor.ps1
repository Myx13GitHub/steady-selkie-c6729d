$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8000
$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$port/"

try {
    $listener.Prefixes.Add($prefix)
    $listener.Start()
} catch {
    Write-Host "No se pudo abrir el puerto $port con localhost. Probando con 127.0.0.1..."
    $listener = New-Object System.Net.HttpListener
    $prefix = "http://127.0.0.1:$port/"
    $listener.Prefixes.Add($prefix)
    $listener.Start()
}

Write-Host "Amigodle abierto en $prefix"
Write-Host "Deja esta ventana abierta mientras juegas. Para cerrar el servidor, pulsa Ctrl+C."
Start-Process $prefix

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".csv"  = "text/csv; charset=utf-8"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".webp" = "image/webp"
    ".svg"  = "image/svg+xml"
    ".ico"  = "image/x-icon"
}

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $requestPath = [System.Uri]::UnescapeDataString($context.Request.Url.LocalPath.TrimStart('/'))

    if ([string]::IsNullOrWhiteSpace($requestPath)) {
        $requestPath = "index.html"
    }

    $fullPath = Join-Path $root $requestPath
    $resolvedRoot = [System.IO.Path]::GetFullPath($root)
    $resolvedPath = [System.IO.Path]::GetFullPath($fullPath)

    if (-not $resolvedPath.StartsWith($resolvedRoot)) {
        $context.Response.StatusCode = 403
        $bytes = [System.Text.Encoding]::UTF8.GetBytes("Prohibido")
    } elseif (Test-Path $resolvedPath -PathType Leaf) {
        $bytes = [System.IO.File]::ReadAllBytes($resolvedPath)
        $extension = [System.IO.Path]::GetExtension($resolvedPath).ToLowerInvariant()
        if ($mimeTypes.ContainsKey($extension)) {
            $context.Response.ContentType = $mimeTypes[$extension]
        } else {
            $context.Response.ContentType = "application/octet-stream"
        }
        $context.Response.StatusCode = 200
    } else {
        $context.Response.StatusCode = 404
        $bytes = [System.Text.Encoding]::UTF8.GetBytes("Archivo no encontrado")
    }

    $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $context.Response.Close()
}
