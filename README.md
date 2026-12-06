# 🪐 TaskOrbit v2 — Future Edition

**Mission Control for your day.** A futuristic todo app — priorities, categories, due dates,
live stats, search, dark space theme — running on **AWS ECS Fargate** with its image in **Amazon ECR**.

> Built from the original TaskOrbit project, rebuilt with an advanced future UI and a
> complete, production-shaped deploy path. See [`DEPLOY.md`](DEPLOY.md) to host it,
> [`ARCHITECTURE.md`](ARCHITECTURE.md) for how it all fits together.

![TaskOrbit architecture](docs/architecture.png)

```
Browser ──► ALB (:80) ──► ECS Fargate tasks (:8000) ◄── image from ECR
                                   ▲
              GitHub Actions / Jenkins / Azure: test → scan → build → push ECR → deploy ECS
```

## ✨ What's new in v2 — the future UI

- **Space theme by default** — animated starfield, aurora glow, glassmorphism cards, orbiting planet logo
- **Progress ring** — a live completion ring plus a plain-words mission status ("3 missions in orbit, 60% complete")
- **Due-date intelligence** — "Due today", "Due tomorrow", "Due in 3d", red **Overdue · 2d late** badges
- **Priority as segmented pills** — Low / Medium / High, colour-coded at a glance
- **Category chips** — auto-built from your tasks; tap to filter, tap again to clear
- **Sort** — newest, due date, or priority
- **Toasts** — "🚀 Mission launched!", "✅ Mission complete!"
- **Keyboard shortcuts** — `/` to search, `N` for a new task
- **Light theme** — one tap on the ☀️ / 🌙 button
- **Live deploy badge** — footer shows the running version, Node.js runtime and uptime from `/api/meta`

No build step, no frontend framework — plain HTML/CSS/JS served by Express, so the
Docker image stays small and fast.

## 🚀 Run locally

```bash
npm install && npm test
npm start                     # http://localhost:8000
# or
docker compose up --build     # http://localhost:8000
```

## 🔌 API

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | ALB / ECS health check |
| GET | `/api/meta` | name, version, runtime, region, uptime |
| GET | `/api/todos?status=active\|done&category=&q=` | list / filter / search |
| POST | `/api/todos` | `{title, priority, category, due}` |
| PUT | `/api/todos/:id` | partial update |
| DELETE | `/api/todos/:id` | |
| DELETE | `/api/todos?completed=true` | clear done |
| GET | `/api/stats` | totals, overdue, completion % |

## ☁️ Deploy to AWS (ECR + ECS) — 3 steps

Full step-by-step in [`DEPLOY.md`](DEPLOY.md). Short version:

```bash
# 1. Infrastructure first (VPC, ALB, ECR, ECS cluster/service, IAM, logs)
cd terraform && terraform init && terraform apply -target=aws_ecr_repository.app

# 2. Push the first image
cd .. && ./scripts/push-image.sh

# 3. Create the rest and open the app
cd terraform && terraform apply
terraform output alb_url
```

Every push after that: `./scripts/deploy.sh` — or let CI/CD do it (below).

## 🔁 CI/CD — pick one

- **GitHub Actions**: `.github/workflows/deploy.yml` — test → Trivy scan → build → push ECR → deploy ECS.
  Secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ACCOUNT_ID`.
- **Jenkins**: `Jenkinsfile` (simple) or `DevSecOps/Jenkinsfile` (SonarQube + OWASP + Trivy).
  Credentials: `aws-creds` (access key/secret) and `aws-account-id` (secret text).
- **Azure DevOps**: `azure-pipelines.yml` (define the AWS values as secret pipeline variables).

**Tear down:** `cd terraform && terraform destroy`

## 📁 Project layout

```
taskorbit/
├── app.js                  # Express app + REST API (/health, /api/meta, /api/todos, /api/stats)
├── views/index.html        # Future UI — space theme, progress ring, orbit logo
├── public/style.css        # Glassmorphism + starfield + aurora theme
├── public/app.js           # Filters, chips, sort, toasts, shortcuts
├── test.js                 # Node test suite (health, meta, CRUD, validation)
├── Dockerfile              # Multi-stage Node 20 Alpine, non-root, healthcheck
├── docker-compose.yaml     # Local run with healthcheck + named volume
├── ecs/task-definition.json# Fargate task definition (with container health check)
├── terraform/              # VPC, ALB, ECR, ECS service, IAM, CloudWatch logs
├── scripts/                # push-image.sh (first push) + deploy.sh (redeploy)
├── .github/workflows/      # GitHub Actions: test → scan → ECR → ECS
├── Jenkinsfile             # Jenkins pipeline
├── DevSecOps/Jenkinsfile   # SonarQube + OWASP + Trivy pipeline
├── azure-pipelines.yml     # Azure DevOps pipeline
├── sonar-project.properties
├── DEPLOY.md               # Step-by-step hosting guide
└── ARCHITECTURE.md         # Diagram, data flow, costs, future roadmap
```

## ⚠️ Notes

- Todos are stored in a JSON file inside the container, so they are **ephemeral** and per-task.
  For real persistence move `load()`/`save()` in `app.js` to DynamoDB or RDS
  (add permissions to the `taskorbit-ecs-task-role`). See the roadmap in `ARCHITECTURE.md`.
- Tasks run in public subnets with public IPs to avoid NAT Gateway cost; for production use
  private subnets + NAT/VPC endpoints and HTTPS (ACM cert on the ALB).
- Terraform's ECS service ignores `task_definition` changes because CI/CD registers new revisions.
- Costs: ALB + 2 Fargate tasks run roughly a few dollars per day; destroy when done.

## 👤 Author

**Darshan Patil** — DevOps | AWS Cloud | Terraform | Docker | Jenkins
GitHub: https://github.com/darshanpatil8799 · LinkedIn: https://www.linkedin.com/in/darshan-devops
