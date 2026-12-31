<#
.SYNOPSIS
  Instalador do OmniGetel Router para Windows (PC comum ou VPS Windows).

.DESCRIPTION
  Faz tudo sozinho, sem precisar de administrador:
    1. Confere o Node.js 22+ (instala o LTS via winget se faltar);
    2. Baixa a versao atual do GitHub (edizioandroid/omnigetel-router);
    3. Instala em %USERPROFILE%\OmniGetelRouter (ou -InstallDir);
       se ja existir instalacao, atualiza o codigo PRESERVANDO a pasta
       data\ (banco, chaves e configuracoes) e o arquivo .env;
    4. Roda npm install e npm run build;
    5. Sobe o servidor, espera responder e abre o painel no navegador.

  Uso em um comando so (PowerShell):
    irm https://raw.githubusercontent.com/edizioandroid/omnigetel-router/main/install.ps1 | iex

  Ou baixe este arquivo e rode:
    powershell -ExecutionPolicy Bypass -File .\install.ps1
    powershell -ExecutionPolicy Bypass -File .\install.ps1 -Port 8080
    powershell -ExecutionPolicy Bypass -File .\install.ps1 -InstallDir D:\OmniGetel

  O painel fica em http://127.0.0.1:3000 (somente neste computador).
  Login inicial: admin / admin123 -- troque a senha no primeiro acesso.
#>
param(
    [string]$InstallDir = (Join-Path $env:USERPROFILE "OmniGetelRouter"),
    [int]$Port = 3000,
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$RepoZipUrl = "https://codeload.github.com/edizioandroid/omnigetel-router/zip/refs/heads/main"
$PortExplicit = $PSBoundParameters.ContainsKey("Port")

function Write-Step($msg) { Write-Host ""; Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "    OK: $msg" -ForegroundColor Green }
function Fail($msg) {
    Write-Host ""
    Write-Host "ERRO: $msg" -ForegroundColor Red
    Write-Host "Nada foi apagado. Corrija o problema acima e rode o instalador de novo."
    exit 1
}

function Update-SessionPath {
    $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $user    = [Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = (@($machine, $user) | Where-Object { $_ }) -join ";"
}

function Get-NodeMajor {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if (-not $cmd) { return 0 }
    try {
        $v = (& node --version) -replace '^v', ''
        return [int]($v.Split('.')[0])
    } catch { return 0 }
}

function Test-PortFree([int]$p) {
    $conn = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
    return (-not $conn)
}

function Test-OmniGetelHealth([int]$p) {
    try {
        $r = Invoke-RestMethod -Uri "http://127.0.0.1:$p/health" -TimeoutSec 3
        return ($r.api.ok -eq $true)
    } catch { return $false }
}

Write-Host ""
Write-Host "OmniGetel Router - instalador para Windows" -ForegroundColor White
Write-Host "Pasta de instalacao: $InstallDir"

# ---------------------------------------------------------------- Node.js
Write-Step "Conferindo o Node.js (precisa ser 22 ou mais novo)"
Update-SessionPath
$nodeMajor = Get-NodeMajor
if ($nodeMajor -lt 22) {
    if ($nodeMajor -eq 0) { Write-Host "    Node.js nao encontrado." }
    else { Write-Host "    Node.js $nodeMajor encontrado, mas o OmniGetel precisa do 22+." }

    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if (-not $winget) {
        Fail "Instale o Node.js LTS em https://nodejs.org/ (botao LTS), feche e abra o PowerShell, e rode o instalador de novo."
    }
    Write-Host "    Instalando o Node.js LTS via winget (pode pedir confirmacao do Windows)..."
    & winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
    if ($LASTEXITCODE -ne 0) {
        Fail "O winget nao conseguiu instalar o Node.js. Instale manualmente em https://nodejs.org/ (botao LTS) e rode o instalador de novo."
    }
    Update-SessionPath
    $nodeMajor = Get-NodeMajor
    if ($nodeMajor -lt 22) {
        Fail "Node.js instalado, mas esta janela do PowerShell ainda nao enxerga. Feche o PowerShell, abra de novo e rode o instalador outra vez."
    }
}
Write-Ok "Node.js $(& node --version)"
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    Fail "O npm nao foi encontrado junto do Node.js. Reinstale o Node.js LTS de https://nodejs.org/ marcando a opcao do npm."
}

# ------------------------------------------------- instalacao anterior?
$isUpdate = Test-Path (Join-Path $InstallDir "package.json")
if ($isUpdate) {
    Write-Step "Instalacao existente encontrada: vou atualizar o codigo"
    Write-Host "    Seus dados (pasta data) e seu .env serao preservados."
    # Porta ja configurada no .env manda, se o usuario nao pediu outra.
    $envFile = Join-Path $InstallDir ".env"
    if (-not $PortExplicit -and (Test-Path $envFile)) {
        $line = Select-String -Path $envFile -Pattern '^\s*PORT\s*=\s*(\d+)' | Select-Object -First 1
        if ($line) { $Port = [int]$line.Matches[0].Groups[1].Value }
    }
    # Se o OmniGetel antigo esta rodando nessa porta, para ele para atualizar.
    if (Test-OmniGetelHealth $Port) {
        $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($conn) {
            Write-Host "    Parando o OmniGetel que esta rodando (PID $($conn.OwningProcess))..."
            Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
            Start-Sleep -Seconds 2
        }
    }
}

# ------------------------------------------------------------------ porta
if (-not (Test-PortFree $Port)) {
    if (Test-OmniGetelHealth $Port) {
        Fail "A porta $Port ja tem um OmniGetel rodando que nao consegui parar. Feche a janela do servidor e rode o instalador de novo, ou use -Port outra."
    }
    $original = $Port
    foreach ($candidate in ($Port + 1)..($Port + 20)) {
        if (Test-PortFree $candidate) { $Port = $candidate; break }
    }
    if ($Port -eq $original) {
        Fail "As portas $original a $($original + 20) estao ocupadas. Rode com -Port escolhendo uma porta livre."
    }
    Write-Host "    A porta $original esta ocupada por outro programa; vou usar a $Port." -ForegroundColor Yellow
}

# ---------------------------------------------------------------- download
Write-Step "Baixando a versao atual do GitHub"
$tmp = Join-Path $env:TEMP ("omnigetel-install-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
try {
    $zip = Join-Path $tmp "omnigetel-router.zip"
    Invoke-WebRequest -Uri $RepoZipUrl -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $src = Get-ChildItem -Path $tmp -Directory | Select-Object -First 1
    if (-not $src -or -not (Test-Path (Join-Path $src.FullName "package.json"))) {
        Fail "O pacote baixado veio incompleto. Confira sua internet e rode o instalador de novo."
    }
    Write-Ok "Download concluido"

    Write-Step "Copiando os arquivos para $InstallDir"
    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    # /E copia tudo; /XD e /XF protegem dados, dependencias e o .env atual.
    & robocopy $src.FullName $InstallDir /E /XD "$InstallDir\data" "$InstallDir\node_modules" "$InstallDir\.output" /XF "$InstallDir\.env" /NFL /NDL /NJH /NJS | Out-Null
    if ($LASTEXITCODE -ge 8) {
        Fail "Falha ao copiar os arquivos (robocopy $LASTEXITCODE). Feche programas que estejam usando a pasta e tente de novo."
    }
    Write-Ok "Arquivos copiados (data e .env preservados)"
} finally {
    Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
}

# -------------------------------------------------------------------- .env
$envFile = Join-Path $InstallDir ".env"
if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $InstallDir ".env.example") $envFile
    Write-Ok "Arquivo .env criado a partir do exemplo"
}
# Garante a porta escolhida no .env.
$envText = Get-Content $envFile -Raw
if ($envText -match '(?m)^\s*PORT\s*=.*$') {
    $envText = $envText -replace '(?m)^\s*PORT\s*=.*$', "PORT=$Port"
} else {
    $envText = $envText.TrimEnd() + "`r`nPORT=$Port`r`n"
}
Set-Content -Path $envFile -Value $envText -Encoding ASCII -NoNewline

# ------------------------------------------------------- dependencias/build
Push-Location $InstallDir
try {
    Write-Step "Instalando dependencias (npm install) - pode demorar alguns minutos"
    & npm.cmd install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) {
        Fail "O npm install falhou. Confira sua internet e rode o instalador de novo; a pasta e seus dados ficaram intactos."
    }
    Write-Ok "Dependencias instaladas"

    Write-Step "Compilando o painel (npm run build)"
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) {
        Fail "O build falhou. Rode o instalador de novo; se repetir, copie a mensagem de erro acima e peca ajuda."
    }
    Write-Ok "Build concluido"
} finally {
    Pop-Location
}

# ------------------------------------------------------- atalhos de uso
$startScript = @"
# Inicia o OmniGetel Router e abre o painel no navegador.
`$ErrorActionPreference = "Stop"
Set-Location `$PSScriptRoot
`$port = $Port
`$envFile = Join-Path `$PSScriptRoot ".env"
if (Test-Path `$envFile) {
    `$line = Select-String -Path `$envFile -Pattern '^\s*PORT\s*=\s*(\d+)' | Select-Object -First 1
    if (`$line) { `$port = [int]`$line.Matches[0].Groups[1].Value }
}
try {
    `$r = Invoke-RestMethod -Uri "http://127.0.0.1:`$port/health" -TimeoutSec 2
    if (`$r.api.ok) { Start-Process "http://127.0.0.1:`$port"; exit 0 }
} catch {}
`$env:HOST = "127.0.0.1"; `$env:PORT = "`$port"
Start-Process -FilePath "node" -ArgumentList "server/standalone.mjs" -WorkingDirectory `$PSScriptRoot -WindowStyle Minimized
foreach (`$i in 1..30) {
    Start-Sleep -Seconds 1
    try {
        `$r = Invoke-RestMethod -Uri "http://127.0.0.1:`$port/health" -TimeoutSec 2
        if (`$r.api.ok) { Start-Process "http://127.0.0.1:`$port"; exit 0 }
    } catch {}
}
Write-Host "O servidor nao respondeu em 30 segundos. Veja a janela minimizada do Node para o erro."
"@
Set-Content -Path (Join-Path $InstallDir "iniciar.ps1") -Value $startScript -Encoding ASCII

$stopScript = @"
# Para o OmniGetel Router que estiver rodando na porta configurada.
`$port = $Port
`$envFile = Join-Path `$PSScriptRoot ".env"
if (Test-Path `$envFile) {
    `$line = Select-String -Path `$envFile -Pattern '^\s*PORT\s*=\s*(\d+)' | Select-Object -First 1
    if (`$line) { `$port = [int]`$line.Matches[0].Groups[1].Value }
}
`$conn = Get-NetTCPConnection -LocalPort `$port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if (`$conn) {
    Stop-Process -Id `$conn.OwningProcess -Force
    Write-Host "OmniGetel parado (porta `$port)."
} else {
    Write-Host "Nenhum servidor escutando na porta `$port."
}
"@
Set-Content -Path (Join-Path $InstallDir "parar.ps1") -Value $stopScript -Encoding ASCII

try {
    $desktop = [Environment]::GetFolderPath("Desktop")
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut((Join-Path $desktop "OmniGetel Router.lnk"))
    $shortcut.TargetPath = "powershell.exe"
    $shortcut.Arguments = "-ExecutionPolicy Bypass -WindowStyle Hidden -File `"$InstallDir\iniciar.ps1`""
    $shortcut.WorkingDirectory = $InstallDir
    $shortcut.Description = "Inicia o OmniGetel Router e abre o painel"
    $shortcut.Save()
    Write-Ok "Atalho 'OmniGetel Router' criado na area de trabalho"
} catch {
    Write-Host "    Nao consegui criar o atalho na area de trabalho (sem problema: use iniciar.ps1 na pasta)." -ForegroundColor Yellow
}

# ------------------------------------------------------------------ subir
Write-Step "Subindo o servidor"
$env:HOST = "127.0.0.1"
$env:PORT = "$Port"
$proc = Start-Process -FilePath "node" -ArgumentList "server/standalone.mjs" `
    -WorkingDirectory $InstallDir -WindowStyle Minimized -PassThru

$up = $false
foreach ($i in 1..45) {
    Start-Sleep -Seconds 1
    if ($proc.HasExited) { break }
    if (Test-OmniGetelHealth $Port) { $up = $true; break }
    if ($i % 10 -eq 0) { Write-Host "    Aguardando o servidor responder... ($i s)" }
}
if (-not $up) {
    Fail "O servidor nao respondeu em 45 segundos. Veja a janela minimizada do Node (barra de tarefas) para a mensagem de erro e rode o instalador de novo."
}
Write-Ok "Servidor no ar em http://127.0.0.1:$Port"

if (-not $NoBrowser) {
    Write-Step "Abrindo o painel no navegador"
    Start-Process "http://127.0.0.1:$Port"
}

Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host " OmniGetel Router instalado e rodando!" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
Write-Host " Painel:        http://127.0.0.1:$Port"
Write-Host " API (clientes): http://127.0.0.1:$Port/v1"
if (-not $isUpdate) {
    Write-Host " Login inicial: admin"
    Write-Host " Senha inicial: admin123"
    Write-Host " IMPORTANTE: troque a senha no primeiro acesso"
    Write-Host " (Configuracoes -> Credenciais da conta)."
}
Write-Host " Pasta:         $InstallDir"
Write-Host " Para parar:    powershell -ExecutionPolicy Bypass -File `"$InstallDir\parar.ps1`""
Write-Host " Para iniciar:  atalho 'OmniGetel Router' na area de trabalho"
Write-Host "                ou powershell -ExecutionPolicy Bypass -File `"$InstallDir\iniciar.ps1`""
Write-Host " Para atualizar: rode este instalador de novo (seus dados ficam)."
Write-Host ""
