param([switch]$Database)
$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
if ($Database) {
    docker compose -f (Join-Path $projectRoot 'compose.yaml') up -d
    if ($LASTEXITCODE -ne 0) { throw 'Could not start PostgreSQL. Start Docker Desktop and retry.' }
}
$pythonPath = Join-Path $projectRoot 'backend\venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonPath)) { throw 'Install backend dependencies first; see README.md.' }
if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'frontend\node_modules\next'))) { throw 'Install frontend dependencies first; see README.md.' }
$env:PYTHONIOENCODING = 'utf-8'
foreach ($portNumber in @(8000, 3000)) {
    if (Get-NetTCPConnection -LocalPort $portNumber -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $portNumber is already in use. Stop the existing server before starting another."
    }
}
$backendPath = Join-Path $projectRoot 'backend'
$frontendPath = Join-Path $projectRoot 'frontend'
$apiProcess = Start-Process -FilePath $pythonPath -ArgumentList 'run.py' -WorkingDirectory $backendPath -WindowStyle Hidden -RedirectStandardOutput (Join-Path $backendPath 'server.stdout.log') -RedirectStandardError (Join-Path $backendPath 'server.stderr.log') -PassThru
$webProcess = Start-Process -FilePath 'node.exe' -ArgumentList 'node_modules/next/dist/bin/next dev' -WorkingDirectory $frontendPath -WindowStyle Hidden -RedirectStandardOutput (Join-Path $frontendPath 'server.stdout.log') -RedirectStandardError (Join-Path $frontendPath 'server.stderr.log') -PassThru
Write-Output "Folio is starting: http://localhost:3000"
Write-Output "API docs: http://localhost:8000/docs"
Write-Output "Backend PID: $($apiProcess.Id); frontend PID: $($webProcess.Id). Logs are in backend/ and frontend/."
