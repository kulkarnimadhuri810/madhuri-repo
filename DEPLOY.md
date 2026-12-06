# Deploy TaskOrbit on AWS — ECR + ECS (Step by Step)

Host the TaskOrbit app on AWS the way this project is designed for:
**Docker image in Amazon ECR → ECS Fargate service → Application Load Balancer → your browser.**

Time: about 20–30 minutes the first time. Cost: roughly a few dollars per day while it runs
(ALB + 2 Fargate tasks) — destroy it when you are done.

## Prerequisites

- An AWS account with an IAM user/role that can create VPC, ECR, ECS, ALB and IAM resources
- AWS CLI v2 installed and configured (`aws configure` / `aws sts get-caller-identity`)
- Docker installed and running (`systemctl start docker`, `systemctl enable docker`)
- Terraform >= 1.5
- Node.js 20 (only for local testing)

```bash
# Sanity checks — all four should print a version / your account id
aws --version && docker --version && terraform version && node --version
aws sts get-caller-identity
```

---

## Path A — Terraform (recommended, everything in code)

### Step 1 — Create the ECR repository first

The ECS service needs an image to exist before it can start, so create ECR first:

```bash
cd terraform
terraform init
terraform apply -target=aws_ecr_repository.app
```

This creates the VPC, subnets and the ECR repo `taskorbit` (scan-on-push on, keeps the last 10 images).

### Step 2 — Build and push the first image

```bash
cd ..
./scripts/push-image.sh        # builds, tags and pushes taskorbit:latest to ECR
```

What it runs, in order:

```bash
aws ecr get-login-password --region ap-south-1 | docker login --username AWS --password-stdin <account>.dkr.ecr.ap-south-1.amazonaws.com
docker build -t taskorbit:latest .
docker tag taskorbit:latest <account>.dkr.ecr.ap-south-1.amazonaws.com/taskorbit:latest
docker push <account>.dkr.ecr.ap-south-1.amazonaws.com/taskorbit:latest
```

### Step 3 — Create the rest and open the app

```bash
cd terraform
terraform apply
terraform output alb_url       # open this URL in your browser
```

Terraform creates: 2 public subnets, ALB + target group (health check `GET /health`),
ECS cluster `taskorbit-cluster`, Fargate service `taskorbit-service` (2 tasks),
execution + task IAM roles, and the CloudWatch log group `/ecs/taskorbit`.

**You should see the TaskOrbit future UI** — dark space theme, orbiting planet, progress ring.
If the ALB returns 503, wait 1–2 minutes for the tasks to become healthy, then refresh.

### Step 4 — Every update after that

```bash
./scripts/deploy.sh            # build → push with a timestamp tag → force new ECS deployment → wait stable
```

Or push to `main` and let GitHub Actions do it (`.github/workflows/deploy.yml`).

### Tear down

```bash
cd terraform && terraform destroy
```

---

## Path B — Console only (no Terraform)

If you want to click through the console once to learn the pieces:

1. **ECR** → Create repository → name `taskorbit`, private, scan on push → copy the URI.
2. **Push the image** (same commands as Path A Step 2, with your ECR URI).
3. **ECS** → Create cluster `taskorbit-cluster` (Fargate).
4. **Task definition** → use `ecs/task-definition.json` as the reference — family `taskorbit`,
   Fargate, 256 CPU / 512 MB, container port 8000, image = your ECR URI, log group `/ecs/taskorbit`,
   health check `wget -qO- http://127.0.0.1:8000/health`.
5. **Service** → 2 desired tasks, ALB in front, target group health check path `/health`,
   security group: ALB open on 80, tasks only from the ALB on 8000.
6. Open the ALB DNS name.

The Terraform in this repo creates exactly this setup — Path A is the repeatable version of Path B.

---

## Path C — Public ECR (alternative, from the ECS & ECR guide)

If you prefer a **public** ECR repository in `us-east-1` (as in the ECS & ECR documentation PDF):

```bash
aws ecr-public get-login-password --region us-east-1 | docker login --username AWS --password-stdin public.ecr.aws
docker build -t taskorbit-ecs-ecr .
docker tag taskorbit-ecs-ecr:latest public.ecr.aws/<alias>/taskorbit-ecs-ecr:latest
docker push public.ecr.aws/<alias>/taskorbit-ecs-ecr:latest
```

Then point the task definition's `image` at that public URI. Note the Terraform in this repo
defaults to **private ECR in ap-south-1** — pick one path and stick to it.

---

## Verify it is healthy

```bash
# Tasks running and stable?
aws ecs describe-services --cluster taskorbit-cluster --services taskorbit-service \
  --region ap-south-1 --query 'services[0].{running:runningCount, desired:desiredCount, status:status}'

# App responding through the ALB?
curl -s $(cd terraform && terraform output -raw alb_url)/health
# {"status":"ok","uptime":123}

# App metadata (version, runtime, region)
curl -s $(cd terraform && terraform output -raw alb_url)/api/meta
# {"name":"taskorbit","version":"2.0.0","status":"ok","runtime":"Node.js v20...","region":"ap-south-1","uptime":...}

# Logs if something looks wrong
aws logs tail /ecs/taskorbit --follow --region ap-south-1
```

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| ALB returns 503 | Tasks not healthy yet / no image | Wait 2 min; check `aws ecs describe-tasks`; confirm the image was pushed |
| Task stops immediately | Image pull error | Check the task's stopped reason in ECS console — usually a wrong ECR URI or missing execution-role permissions |
| Health check failing | App not listening on 8000 | `curl localhost:8000/health` in the container; check `PORT` env is 8000 |
| `deploy.sh` fails at ECS step | Infra not created yet | Run Path A Steps 1–3 first; `push-image.sh` is the right script for the first push |
| Tasks keep restarting | Health check too strict | The task definition already allows a 10s start period; check logs for a crash loop |
| Old tasks still serving | New deployment not picked up | `aws ecs update-service --force-new-deployment`; Terraform ignores `task_definition` on purpose — CI/CD owns revisions |

## Costs (approx, ap-south-1)

| Resource | Rough cost |
|---|---|
| ALB | ~$0.025/hour + data |
| 2 × Fargate tasks (0.25 vCPU, 0.5 GB) | ~$0.03/hour total |
| ECR storage | ~$0.10/GB/month |
| CloudWatch logs (7-day retention) | pennies |

**Destroy when done:** `cd terraform && terraform destroy`.
