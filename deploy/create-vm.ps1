<#
  Creates a GCE VM for the Universal Herbal CRM, uploads the source, and deploys it.
  Requires: a billing account linked to the project, gcloud authenticated, Docker not needed locally.
#>
$ErrorActionPreference = 'Stop'

$Gcloud   = 'C:\Users\unive\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'
$Project  = 'universal-herbal-web'
$Zone     = 'us-central1-a'
$Instance = 'universal-herbal-web'
$Machine  = 'e2-medium'
$Archive  = 'deploy/app.tar.gz'
$AppDir   = '/opt/universal-herbal'

function Invoke-Gcloud {
  param([string[]]$GcloudArgs, [switch]$AllowFail)
  $output = & $Gcloud @GcloudArgs 2>&1
  if ($LASTEXITCODE -ne 0 -and -not $AllowFail) {
    throw "gcloud $($GcloudArgs -join ' ') failed:`n$output"
  }
  return $output
}

# 1. Compute Engine API (fails clearly when billing is missing).
$enable = & $Gcloud services enable compute.googleapis.com --project $Project 2>&1
if ($LASTEXITCODE -ne 0) {
  throw "Cannot enable Compute Engine API on '$Project'. Link a billing account first.`n$enable"
}

# 2. Firewall rules. The SSH rule is restricted to this machine's public IP.
Invoke-Gcloud @('compute','firewall-rules','create','uh-allow-web','--network=default','--allow=tcp:80,tcp:443','--target-tags=uh-web','--project',$Project) -AllowFail | Out-Null
try {
  $myIp = (Invoke-RestMethod -Uri 'https://api.ipify.org' -TimeoutSec 10).Trim()
  Invoke-Gcloud @('compute','firewall-rules','create','uh-allow-ssh','--network=default',"--allow=tcp:22","--source-ranges=$myIp/32",'--target-tags=uh-web','--project',$Project) -AllowFail | Out-Null
} catch {
  Write-Warning "Could not detect local IP; relying on the default VPC SSH rule. $_"
}

# 3. Create the VM (idempotent).
$existing = & $Gcloud compute instances describe $Instance --zone $Zone --project $Project 2>$null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Creating VM $Instance ($Machine) in $Zone ..."
  Invoke-Gcloud @('compute','instances','create',$Instance,
    '--project',$Project,'--zone',$Zone,
    '--machine-type',$Machine,
    '--image-family=ubuntu-2404-lts-amd64','--image-project=ubuntu-os-cloud',
    '--boot-disk-size=30GB','--tags=uh-web','--quiet') | Out-Null
} else {
  Write-Host "VM $Instance already exists; reusing it."
}

$publicIp = (Invoke-Gcloud @('compute','instances','describe',$Instance,'--zone',$Zone,'--project',$Project,'--format=value(networkInterfaces[0].accessConfigs[0].natIP)')).Trim()
$publicHost = "$publicIp.nip.io"

# 4. Package the source without dependencies, build output or local secrets.
Write-Host "Packaging source ..."
$tarArgs = @(
  '-czf', $Archive,
  '--exclude=node_modules', '--exclude=*/node_modules',
  '--exclude=.next',      '--exclude=*/.next',
  '--exclude=dist',       '--exclude=*/dist',
  '--exclude=.git',       '--exclude=*/.git',
  '--exclude=.env',       '--exclude=*/.env',
  '--exclude=.env.*',     '--exclude=*/.env.*',
  '--exclude=app.tar.gz',
  '-C', (Get-Location).Path, '.'
)
& tar.exe @tarArgs
if ($LASTEXITCODE -ne 0) { throw 'Failed to create source archive.' }

# 5. Upload and deploy.
Write-Host "Uploading to $Instance ..."
Invoke-Gcloud @('compute','scp',$Archive,"${Instance}:/tmp/app.tar.gz",'--zone',$Zone,'--project',$Project,'--quiet') | Out-Null

Write-Host "Deploying containers ..."
$remote = "sudo mkdir -p $AppDir && sudo tar -xzf /tmp/app.tar.gz -C $AppDir && sudo bash $AppDir/deploy/setup-vm.sh $publicHost"
Invoke-Gcloud @('compute','ssh',$Instance,'--zone',$Zone,'--project',$Project,'--command',$remote,'--quiet') | ForEach-Object { Write-Host $_ }

Write-Host ''
Write-Host "Live link: https://$publicHost" -ForegroundColor Green
