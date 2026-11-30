# Hosting Universal Herbal CRM on a GCP VM

Target: **e2-medium (2 vCPU / 4 GB)** Ubuntu 24.04 VM in `us-central1-a`,
project `universal-herbal-web`, with PostgreSQL, MongoDB, Redis, NestJS API,
a BullMQ worker, Next.js web app and a Caddy HTTPS reverse proxy.

## Before running

1. Link a billing account to the project (Compute Engine requires billing,
   including the free tier):
   <https://console.cloud.google.com/billing/linkedaccount?project=universal-herbal-web>
2. Make sure `gcloud` is authenticated:
   `gcloud auth login` and `gcloud config set project universal-herbal-web`.

## Deploy

From the repository root in PowerShell:

```powershell
.\deploy\create-vm.ps1
```

The script:

- enables the Compute Engine API,
- opens ports 80/443 (and 22 from your current IP),
- creates the `universal-herbal-web` VM if it does not exist,
- uploads a clean copy of the source (no `node_modules`, build output or local `.env` files),
- installs Docker on the VM, generates random DB/JWT secrets, applies Prisma
  migrations, and starts all containers (including Redis and the worker).

The final line prints the live `https://<ip>.nip.io` link.

## Useful commands

```powershell
$gcloud = 'C:\Users\unive\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'
& $gcloud compute ssh universal-herbal-web --zone us-central1-a --project universal-herbal-web
```

On the VM:

```bash
cd /opt/universal-herbal
docker compose --env-file deploy/.env.gcp -f deploy/docker-compose.gcp.yml ps
docker compose --env-file deploy/.env.gcp -f deploy/docker-compose.gcp.yml logs -f worker
docker compose --env-file deploy/.env.gcp -f deploy/docker-compose.gcp.yml down
```

To stop billing charges when not needed:

```powershell
& $gcloud compute instances stop universal-herbal-web --zone us-central1-a --project universal-herbal-web
```
