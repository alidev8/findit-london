# FindIt London - one-time local setup for Windows
#   1. Creates backend\.env with random secrets if it does not exist yet
#   2. Installs SQL Server Express if it is missing
#   3. Turns on TCP/IP (port 1433) and SQL Server logins
#   4. Creates the database from database\schema.sql (optionally with demo data)
#   5. Creates the SQL login the backend uses
# Run it through FindIt-Setup.bat (it asks for administrator rights).

$ErrorActionPreference = 'Stop'

# ---- Re-launch as Administrator if needed ----------------------
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "Asking for administrator rights..." -ForegroundColor Yellow
    Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit
}

$Root     = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
$DbDir    = Join-Path $Root 'database'
$EnvFile  = Join-Path $Root 'backend\.env'
$EnvExample = Join-Path $Root 'backend\.env.example'
$Instance = 'SQLEXPRESS'
$Service  = 'MSSQL$SQLEXPRESS'
$Port     = 1433
$DbName   = 'FindItDB'

function Step($msg) { Write-Host ""; Write-Host "==> $msg" -ForegroundColor Cyan }
function Done($msg) { Write-Host "    OK  $msg" -ForegroundColor Green }
function Fail($msg) {
    Write-Host ""
    Write-Host "    ERROR: $msg" -ForegroundColor Red
    Write-Host ""
    Read-Host "Press Enter to close"
    exit 1
}

function Invoke-Sql($conn, [string]$sqlText) {
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = $sqlText
    $cmd.CommandTimeout = 300
    [void]$cmd.ExecuteNonQuery()
}

function Invoke-SqlFile($conn, [string]$path) {
    if (-not (Test-Path $path)) { Fail "Missing SQL file: $path" }
    $text = [IO.File]::ReadAllText($path, [Text.Encoding]::UTF8)
    $batches = [regex]::Split($text, '(?im)^\s*GO\s*;?\s*$')
    foreach ($b in $batches) {
        if ($b.Trim().Length -eq 0) { continue }
        Invoke-Sql $conn $b
    }
}

# ---- SQL Server Express installer helpers ----------------------
$WorkDir   = Join-Path $env:TEMP 'FindIt-SQLExpress'
$MediaUrls = @(
    # SQL Server 2025 Express - full offline English installer (~300 MB)
    'https://download.microsoft.com/download/dea8c210-c44a-4a9d-9d80-0c81578860c5/ENU/SQLEXPR_x64_ENU.exe',
    # SQL Server 2022 Express - same, older version (fallback)
    'https://download.microsoft.com/download/3/8/d/38de7036-2433-4207-8eae-06e247e17b25/SQLEXPR_x64_ENU.exe'
)
$SseiUrl   = 'https://download.microsoft.com/download/7ab8f535-7eb8-4b16-82eb-eca0fa2d38f3/SQL2025-SSEI-Expr.exe'

function Test-MicrosoftSigned([string]$file) {
    if (-not (Test-Path $file)) { return $false }
    if ((Get-Item $file).Length -lt 1MB) { return $false }
    $sig = Get-AuthenticodeSignature -FilePath $file
    return ($sig.Status -eq 'Valid' -and $sig.SignerCertificate.Subject -like '*O=Microsoft Corporation*')
}

function Get-File([string]$url, [string]$dest) {
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try {
        if (Test-MicrosoftSigned $dest) {
            Write-Host "    Using the installer that was already downloaded" -ForegroundColor Green
            return $true
        }
        Write-Host "    Downloading $url"
        $curl = Join-Path $env:SystemRoot 'System32\curl.exe'
        if (Test-Path $curl) {
            # -C - resumes a partly downloaded file instead of starting over
            & $curl -L --fail --retry 3 -C - -o $dest $url
        } else {
            if (Test-Path $dest) { Remove-Item $dest -Force }
            $ProgressPreference = 'SilentlyContinue'
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            try { Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing } catch { Write-Host "    $($_.Exception.Message)" }
        }
    } finally { $ErrorActionPreference = $old }
    $ok = Test-MicrosoftSigned $dest
    if ($ok) { Write-Host "    Download OK (signed by Microsoft)" -ForegroundColor Green }
    else {
        Write-Host "    Download failed or file not valid" -ForegroundColor Yellow
        if (Test-Path $dest) { Remove-Item $dest -Force -ErrorAction SilentlyContinue }
    }
    return $ok
}

function Show-SetupLog {
    $log = Get-ChildItem 'C:\Program Files\Microsoft SQL Server\*\Setup Bootstrap\Log\Summary.txt' -ErrorAction SilentlyContinue |
           Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($log) {
        Write-Host "    SQL setup log: $($log.FullName)" -ForegroundColor Yellow
        Get-Content $log.FullName -TotalCount 30 | ForEach-Object { Write-Host "      $_" }
    }
}

function Install-FromMedia([string]$exe) {
    $me = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $setupArgs = "/QS /IACCEPTSQLSERVERLICENSETERMS /SUPPRESSPRIVACYSTATEMENTNOTICE /ENU /ACTION=Install " +
                 "/FEATURES=SQLEngine /INSTANCENAME=SQLEXPRESS /TCPENABLED=1 /UPDATEENABLED=False " +
                 "/SQLSYSADMINACCOUNTS=`"$me`" `"BUILTIN\Administrators`""
    Write-Host "    Running the SQL Server installer - a progress window will appear, do not close it..."
    $p = Start-Process -FilePath $exe -ArgumentList $setupArgs -Wait -PassThru
    Write-Host "    Installer finished (exit code $($p.ExitCode))"
    if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 3010) { Show-SetupLog }
}

function Install-SqlExpress {
    New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
    $media = Join-Path $WorkDir 'SQLEXPR_x64_ENU.exe'
    $ok = $false
    foreach ($u in $MediaUrls) {
        if (Get-File $u $media) { $ok = $true; break }
    }
    if (-not $ok) {
        Write-Host "    Trying Microsoft's web installer to fetch the setup files..." -ForegroundColor Yellow
        if (Test-Path $media) { Remove-Item $media -Force }
        $ssei = Join-Path $WorkDir 'SQL2025-SSEI-Expr.exe'
        if (Get-File $SseiUrl $ssei) {
            [void](Start-Process -FilePath $ssei -ArgumentList "/ACTION=Download /MEDIAPATH=`"$WorkDir`" /MEDIATYPE=Core /QUIET" -Wait -PassThru)
            $found = Get-ChildItem -Path $WorkDir -Filter 'SQLEXPR*.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($found -and (Test-MicrosoftSigned $found.FullName)) { $media = $found.FullName; $ok = $true }
        }
    }
    if ($ok) { Install-FromMedia $media; return }
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Write-Host "    Trying winget as a last resort..." -ForegroundColor Yellow
        winget install -e --id Microsoft.SQLServer.2025.Express --silent --accept-package-agreements --accept-source-agreements
    }
}

try {
    Write-Host ""
    Write-Host "  FindIt local setup" -ForegroundColor White
    Write-Host "  ------------------" -ForegroundColor White

    # ---- 1. Read (or create) backend\.env ----------------------
    if (-not (Test-Path $EnvFile)) {
        Step "Creating backend\.env with random secrets"
        if (-not (Test-Path $EnvExample)) { Fail "backend\.env.example is missing" }
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        function New-Secret([int]$bytes) { $b = New-Object byte[] $bytes; $rng.GetBytes($b); ($b | ForEach-Object { $_.ToString('x2') }) -join '' }
        $text = [IO.File]::ReadAllText($EnvExample)
        $text = $text -replace '(?m)^DB_PASSWORD=.*$', ('DB_PASSWORD=Fi' + (New-Secret 12) + '!')
        $text = $text -replace '(?m)^JWT_SECRET=.*$', ('JWT_SECRET=' + (New-Secret 32))
        [IO.File]::WriteAllText($EnvFile, $text)
        Done "Created $EnvFile"
    }
    Step "Reading backend\.env"
    $envVars = @{}
    foreach ($line in Get-Content $EnvFile) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
            $k = $Matches[1]
            $v = $Matches[2].Trim()
            if ($v.Length -ge 2 -and (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'")))) {
                $v = $v.Substring(1, $v.Length - 2)
            }
            $envVars[$k] = $v
        }
    }
    $dbUser = $envVars['DB_USER']
    $dbPass = $envVars['DB_PASSWORD']
    if (-not $dbUser -or -not $dbPass) { Fail "DB_USER and DB_PASSWORD must be set in backend\.env" }
    if ($dbUser -notmatch '^[A-Za-z0-9_]+$') { Fail "DB_USER may only contain letters, numbers and _" }
    if ($envVars['DB_PORT']) { $Port = [int]$envVars['DB_PORT'] }
    if ($envVars['DB_NAME']) { $DbName = $envVars['DB_NAME'] }
    if ($DbName -notmatch '^[A-Za-z0-9_]+$') { Fail "DB_NAME may only contain letters, numbers and _" }
    Done "App will log in to SQL Server as '$dbUser' on port $Port"

    # ---- 2. SQL Server Express ---------------------------------
    Step "Checking for SQL Server Express"
    $svc = Get-Service -Name $Service -ErrorAction SilentlyContinue
    if (-not $svc) {
        Write-Host "    Not installed - installing SQL Server Express now." -ForegroundColor Yellow
        Write-Host "    This downloads about 300 MB from download.microsoft.com and takes 5-15 minutes." -ForegroundColor Yellow
        Install-SqlExpress
        Start-Sleep -Seconds 3
        $svc = Get-Service -Name $Service -ErrorAction SilentlyContinue
        if (-not $svc) {
            Start-Process "https://www.microsoft.com/en-us/sql-server/sql-server-downloads"
            Fail "SQL Server Express could not be installed automatically. On the page that just opened, download 'Express', pick 'Basic', finish the install, then run FindIt-Setup.bat again."
        }
    }
    Done "SQL Server Express is installed ($Service)"

    # ---- 3. TCP/IP + SQL logins --------------------------------
    Step "Turning on TCP/IP (port $Port) and SQL Server logins"
    $instId = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL').$Instance
    if (-not $instId) { Fail "Could not find the SQLEXPRESS instance in the registry." }
    $base = "HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\$instId\MSSQLServer"
    Set-ItemProperty -Path $base -Name 'LoginMode' -Value 2 -Type DWord
    Set-ItemProperty -Path "$base\SuperSocketNetLib\Tcp" -Name 'Enabled' -Value 1 -Type DWord
    Set-ItemProperty -Path "$base\SuperSocketNetLib\Tcp\IPAll" -Name 'TcpPort' -Value "$Port"
    Set-ItemProperty -Path "$base\SuperSocketNetLib\Tcp\IPAll" -Name 'TcpDynamicPorts' -Value ''
    Done "Settings saved ($instId)"

    Step "Restarting SQL Server"
    Set-Service -Name $Service -StartupType Automatic
    Restart-Service -Name $Service -Force
    (Get-Service -Name $Service).WaitForStatus('Running', [TimeSpan]::FromSeconds(60))
    Start-Sleep -Seconds 3
    Done "SQL Server is running"

    # ---- 4. Database -------------------------------------------
    Step "Connecting with your Windows account"
    $admin = New-Object System.Data.SqlClient.SqlConnection "Server=.\$Instance;Database=master;Integrated Security=True;TrustServerCertificate=True;Connect Timeout=30"
    $admin.Open()
    Done "Connected"

    $check = $admin.CreateCommand()
    $check.CommandText = "SELECT DB_ID('$DbName')"
    $exists = -not ($check.ExecuteScalar() -is [DBNull])
    $create = $true
    if ($exists) {
        $ans = Read-Host "    $DbName already exists. Reset it? ALL its data will be deleted. [y/N]"
        $create = ($ans -match '^(y|yes)$')
    }
    if ($create) {
        if ($exists) {
            Step "Deleting the old $DbName"
            Invoke-Sql $admin "ALTER DATABASE [$DbName] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$DbName];"
            Done "Old database removed"
        }
        Step "Creating $DbName tables, lookup data and the admin account"
        Invoke-Sql $admin "CREATE DATABASE [$DbName]"
        $admin.ChangeDatabase($DbName)
        Invoke-SqlFile $admin (Join-Path $DbDir 'schema.sql')
        Done "Database ready"

        $demo = Read-Host "    Add London demo data (3 users, 9 reports)? [Y/n]"
        if ($demo -notmatch '^(n|no)$') {
            Invoke-SqlFile $admin (Join-Path $DbDir 'demo-data.sql')
            Done "Demo data added (password for demo accounts: DemoPass#2026)"
        }
    } else {
        Done "Keeping the existing $DbName"
    }

    # ---- 5. App login ------------------------------------------
    Step "Creating the SQL login '$dbUser' for the backend"
    $admin.ChangeDatabase('master')
    $pw = $dbPass.Replace("'", "''")
    Invoke-Sql $admin @"
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'$dbUser')
    CREATE LOGIN [$dbUser] WITH PASSWORD = N'$pw', CHECK_POLICY = OFF, DEFAULT_DATABASE = [$DbName];
ELSE
    ALTER LOGIN [$dbUser] WITH PASSWORD = N'$pw', CHECK_POLICY = OFF;
ALTER LOGIN [$dbUser] ENABLE;
"@
    $admin.ChangeDatabase($DbName)
    Invoke-Sql $admin @"
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'$dbUser')
    CREATE USER [$dbUser] FOR LOGIN [$dbUser];
ELSE
    ALTER USER [$dbUser] WITH LOGIN = [$dbUser];
ALTER ROLE db_owner ADD MEMBER [$dbUser];
"@
    $admin.Close()
    Done "Login ready"

    # ---- 6. Test exactly what the app will do ------------------
    Step "Testing the app's connection (127.0.0.1,$Port as $dbUser)"
    $csb = New-Object System.Data.SqlClient.SqlConnectionStringBuilder
    $csb['Data Source']            = "127.0.0.1,$Port"
    $csb['Initial Catalog']        = $DbName
    $csb['User ID']                = $dbUser
    $csb['Password']               = $dbPass
    $csb['TrustServerCertificate'] = $true
    $csb['Connect Timeout']        = 15
    $test = New-Object System.Data.SqlClient.SqlConnection $csb.ConnectionString
    $test.Open()
    $q = $test.CreateCommand()
    $q.CommandText = "SELECT (SELECT COUNT(*) FROM Categories), (SELECT COUNT(*) FROM Logins)"
    $r = $q.ExecuteReader(); [void]$r.Read()
    $cats = $r.GetInt32(0); $logins = $r.GetInt32(1)
    $r.Close(); $test.Close()
    Done "Works - $cats categories, $logins login(s) in the database"

    Write-Host ""
    Write-Host "  ============================================================" -ForegroundColor Green
    Write-Host "   Setup complete!" -ForegroundColor Green
    Write-Host "   Next: double-click FindIt-Start.bat" -ForegroundColor Green
    Write-Host "   Admin login:  admin@findit.com  /  Admin@123" -ForegroundColor Green
    Write-Host "  ============================================================" -ForegroundColor Green
    Write-Host ""
    Read-Host "Press Enter to close"
}
catch {
    Fail $_.Exception.Message
}
