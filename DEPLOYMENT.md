# Deploying MAISON ÉCLAT

Docker image → ECR → one EC2 host, with Jenkins driving the pipeline and
Terraform owning the infrastructure.

```
   your machine                    AWS                         customer
  ┌──────────────┐         ┌──────────────────┐
  │ git push     │         │  ECR (registry)  │
  └──────┬───────┘         └────────▲─────────┘
         │                          │ push (Jenkins)
  ┌──────▼───────┐                  │                    ┌──────────────┐
  │   Jenkins    │──────────────────┘                    │   browser    │
  │ (container)  │                                       └──────▲───────┘
  └──────┬───────┘                                              │ :80
         │ ssh: deploy.sh <image>                               │
         │                  ┌───────────────────────────────────┴──┐
         └─────────────────▶│ EC2 · docker run · Express + SPA     │
                            │      pulls from ECR via IAM role     │
                            └──────────────────────────────────────┘
```

Payments go to **Razorpay**; accounts and orders to **Supabase**. Neither runs
on AWS, so there is no database to operate.

---

## 0. Prerequisites

| Tool | Why | Check |
| --- | --- | --- |
| Node 24+ | build and local dev | `node -v` |
| Docker Desktop | build and run the image | `docker version` |
| Terraform 1.6+ | provision AWS | `terraform version` |
| AWS CLI v2 | credentials, ECR login | `aws --version` |
| An SSH key | reaching the instance | `ls ~/.ssh/id_ed25519.pub` |

Generate a key if you do not have one:

```bash
ssh-keygen -t ed25519 -C "eclat-deploy"
```

Authenticate the AWS CLI yourself — never paste access keys into a chat or into
any file in this repo:

```bash
aws configure
```

---

## 1. Accounts and keys

### Razorpay

Free, instant, no invitation — which is why this project uses it instead of
Stripe.

1. Sign up at <https://razorpay.com>.
2. **Settings → API Keys → Generate Test Key**. You get `rzp_test_…` and a
   secret. The secret is shown **once**.
3. **Settings → Webhooks → Add New Webhook**:
   - URL `https://<your-host>/api/webhook` (or a tunnel while developing)
   - Secret: a string you invent — put the same value in `RAZORPAY_WEBHOOK_SECRET`
   - Events: `order.paid` and `payment.captured`

Test cards: `4111 1111 1111 1111`, any future expiry, any CVV. Test UPI id
`success@razorpay`. Nothing is ever charged in test mode.

> **Currency.** Razorpay test accounts settle in **INR** — international
> currencies need account activation. The catalogue is authored in USD and
> converted in one place, [`src/lib/pricing.ts`](src/lib/pricing.ts), at a fixed
> `USD_TO_INR`. Both the browser and the server import it, so the displayed
> price and the charged amount cannot drift apart. Change the rate there and the
> whole store follows.

### Supabase

1. Create a project at <https://supabase.com>.
2. **SQL Editor → New query** → paste [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
   - Already ran the older Stripe-era schema? Run
     [`supabase/migrations/0001_stripe_to_razorpay.sql`](supabase/migrations/0001_stripe_to_razorpay.sql)
     instead. It is safe to run more than once.
3. **Project Settings → API** for the four values below.

### `.env.local`

```bash
cp .env.example .env.local
```

Fill it in. It is gitignored; keep it that way.

| Variable | Side | Notes |
| --- | --- | --- |
| `RAZORPAY_KEY_ID` | server | also handed to the browser by `/api/checkout` |
| `RAZORPAY_KEY_SECRET` | server | **secret** — signs and verifies payments |
| `RAZORPAY_WEBHOOK_SECRET` | server | **secret** — verifies webhook bodies |
| `VITE_SUPABASE_URL` | browser | compiled into the bundle |
| `VITE_SUPABASE_ANON_KEY` | browser | compiled in; safe, RLS protects the data |
| `SUPABASE_URL` | server | |
| `SUPABASE_SERVICE_ROLE_KEY` | server | **secret** — bypasses RLS entirely |

The app runs without any of them: you get the 3D storefront with checkout
disabled and a "connect Supabase" note. That is deliberate — a missing key
degrades the store rather than breaking it.

---

## 2. Run it locally

**Development**, two terminals, hot reload:

```bash
npm run dev
```

```bash
npm run dev:server
```

Vite serves the SPA on `:5173` and proxies `/api` to the Express server on
`:3000`, so relative `fetch('/api/…')` calls behave exactly as they do in
production.

**Production parity**, one container:

```bash
docker compose up --build
```

The whole store — 3D front end and API — on <http://localhost:3000>.

### Receiving webhooks locally

Razorpay cannot reach your laptop. Either expose it with a tunnel
(`cloudflared tunnel --url http://localhost:3000`) and point the webhook there,
or rely on `/api/verify`, which persists the order after checking the payment
signature. That second path is why local checkout stores orders at all.

---

## 3. Provision AWS

```bash
cd infra/terraform
```

```bash
cp terraform.tfvars.example terraform.tfvars
```

Edit `terraform.tfvars` and set `allowed_ssh_cidr` to your own address:

```bash
curl ifconfig.me
```

Then:

```bash
terraform init
```

```bash
terraform plan
```

**Read the plan before applying.** It creates billable resources in your
account. When you are satisfied:

```bash
terraform apply
```

Outputs give you everything the pipeline needs:

```bash
terraform output
```

### Put the runtime secrets on the host

Terraform never sees your keys. State files store every managed value in
plaintext, so putting them in a `.tf` would write your service-role key to disk.
They go onto the instance directly, once:

```bash
ssh ec2-user@<public_ip> 'sudo tee /opt/eclat/.env > /dev/null && sudo chmod 600 /opt/eclat/.env' < .env.local
```

Strip the `VITE_*` lines first if you like — they are compiled into the bundle
at build time and ignored at runtime.

### What gets created

| Resource | Purpose |
| --- | --- |
| ECR repository | image registry, keeps the newest 10 images |
| EC2 instance | Amazon Linux 2023, Docker, encrypted 20 GB gp3 root |
| IAM role + instance profile | pulls from ECR with rotating credentials — no stored keys |
| Security group | `:80` public, `:22` from your address only |
| Key pair | your SSH public key |
| Elastic IP | only if `create_eip = true` |

The instance also carries the SSM policy, so `aws ssm start-session --target <id>`
gets you a shell if your home IP changes and SSH locks you out.

---

## 4. Jenkins

```bash
cd jenkins
```

```bash
cp .env.example .env
```

Edit `jenkins/.env` and set a long `JENKINS_ADMIN_PASSWORD`. It is gitignored.
That account can drive the host's Docker daemon, which is equivalent to root on
your machine — treat it accordingly.

```bash
docker compose up -d --build
```

Open <http://localhost:8080> and sign in with those credentials. There is no
"initial admin password" step: the account is created declaratively by
[`jenkins/casc.yaml`](jenkins/casc.yaml) on first boot.

> **Why it is set up this way.** The image disables Jenkins' setup wizard so the
> controller comes up reproducibly. On its own that would leave Jenkins with *no
> security realm* — unauthenticated full admin on a box that mounts the Docker
> socket. `casc.yaml` is what closes that: it declares the login and denies
> anonymous access, and Jenkins refuses to boot if it cannot apply it. The
> compose file also binds port 8080 to `127.0.0.1` rather than every interface,
> so the controller is not reachable from the rest of your network.

### Credentials to create

**Manage Jenkins → Credentials → System → Global**:

| ID | Kind | Value |
| --- | --- | --- |
| `aws-credentials` | Username with password | access key id / secret access key |
| `ec2-ssh-key` | SSH username with private key | username `ec2-user`, your private key |
| `supabase-url` | Secret text | `VITE_SUPABASE_URL` |
| `supabase-anon-key` | Secret text | `VITE_SUPABASE_ANON_KEY` |

The IDs must match exactly — the `Jenkinsfile` looks them up by name.

Note what is *not* here: no Razorpay keys, no Supabase service-role key. Those
live only on the EC2 host. Jenkins builds and ships the image; it never holds
the secrets the running app uses.

### The job

**New Item → Pipeline**, then:

- **Pipeline script from SCM** → Git → this repository → `Jenkinsfile`
- Build with parameters:
  - `ECR_REPO` — `terraform output -raw ecr_repository_url`
  - `DEPLOY_HOST` — `terraform output -raw public_ip`
  - `AWS_REGION` — matches your Terraform region
  - `DEPLOY` — untick to build and push without touching the live site

### What it does

| Stage | Action |
| --- | --- |
| Checkout | clone, resolve the short SHA used as the image tag |
| Install | `npm ci` |
| Verify | lint and build, in parallel |
| Image | `docker build`, tagged with the SHA **and** `latest` |
| Push | ECR login, push both tags |
| Deploy | ssh → `/opt/eclat/deploy.sh <image>:<sha>` |
| Smoke test | `curl` the public `/api/health` |

Deploys reference the **commit SHA**, not `latest`. A deploy is therefore
reproducible, and a rollback is just naming an older tag.

---

## 5. Operating it

**Health:**

```bash
curl http://<public_ip>/api/health
```

Reports whether payments and the database are configured — useful for catching
a missing key without reading logs.

**Logs:**

```bash
ssh ec2-user@<public_ip> 'docker logs --tail 100 -f eclat'
```

**Roll back** to any tag still in ECR:

```bash
ssh ec2-user@<public_ip> 'sudo /opt/eclat/deploy.sh <ecr_repo>:<older_sha>'
```

`deploy.sh` also rolls back on its own if a new image fails its health check: it
remembers what was running and restarts it, so a bad build leaves the previous
version serving rather than taking the site down.

---

## 6. Cost, honestly

Free-tier eligible **if** your account is within its first 12 months. AWS moved
newer accounts onto a credit model instead, so check before assuming.

| Resource | Free tier | After it lapses (ap-south-1, approx.) |
| --- | --- | --- |
| EC2 t3.micro | 750 hrs/month | ~$7.50/month |
| EBS 20 GB gp3 | 30 GB | ~$1.80/month |
| Public IPv4 | 750 hrs/month | ~$3.60/month |
| ECR storage | 500 MB | ~$0.10/GB/month |
| Data transfer out | 100 GB/month | tiered |

The lifecycle policy expires all but the newest 10 images, which keeps ECR
inside the free allowance for a project this size.

**Tear everything down:**

```bash
cd infra/terraform && terraform destroy
```

That removes every resource including the ECR repository and its images.
Supabase and Razorpay are separate accounts and are unaffected.

---

## 7. Known limitations

Worth stating plainly rather than discovering later.

- **HTTP only.** No TLS, so traffic is in the clear and Razorpay will not send
  webhooks to an `http://` endpoint. For real use, put the instance behind a
  domain with a certificate — Caddy on the host is the cheapest route, an ALB
  or CloudFront the more conventional one.
- **Single instance, no redundancy.** A deploy is a brief container swap, and
  losing the instance loses the site until Terraform rebuilds it. There is no
  load balancer by design: an ALB costs more per month than the server.
- **Supabase browser keys are baked into the image at build time.** That is how
  Vite works, so an image is environment-specific. One image per environment is
  fine at this size; serving the config from `/api` at runtime is the fix if
  that stops being true.
- **Local Terraform state.** No locking, not shared. Move it to the S3 backend
  sketched in `versions.tf` before a second person touches this.
- **The catalogue is still a TypeScript file**, not the database. Phase 2b in
  the README covers moving it.
