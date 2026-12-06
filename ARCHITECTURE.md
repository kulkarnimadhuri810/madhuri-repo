# TaskOrbit — Architecture

## The picture

![TaskOrbit architecture](docs/architecture.png)

```
                          ┌──────────────────────────────┐
                          │  GitHub / Jenkins / Azure    │
                          │  test → scan → build → push  │
                          └──────────────┬───────────────┘
                                         │ image: taskorbit:<sha>
                                         ▼
  User ──► Internet ──► ┌─────────────┐  ┌──────────────────┐
                        │  ALB :80    │  │  Amazon ECR      │
                        │  (public)   │  │  taskorbit repo  │
                        └──────┬──────┘  │  scan-on-push    │
                               │         └────────┬─────────┘
                               ▼                  │ pull
                        ┌──────────────────────────────────┐
                        │  ECS Fargate — taskorbit-service │
                        │  2 tasks · 0.25 vCPU · 0.5 GB    │
                        │  ┌─────────┐   ┌─────────┐       │
                        │  │ Task 1  │   │ Task 2  │       │
                        │  │ Node 20 │   │ Node 20 │       │
                        │  │ :8000   │   │ :8000   │       │
                        │  └─────────┘   └─────────┘       │
                        │  health check: GET /health      │
                        └──────────────────────────────────┘
                               │ logs
                               ▼
                        CloudWatch Logs /ecs/taskorbit
```

## Data flow — one request

1. **Browser** hits the ALB DNS name on port 80.
2. **ALB** forwards to a healthy Fargate task on port 8000 (target group health check: `GET /health`).
3. **Express** serves the future UI (`views/index.html` + `public/*`) or answers the REST API.
4. **Todos** are read/written to `data/todos.json` inside the task (see the persistence note below).
5. **Logs** stream to CloudWatch Logs (`/ecs/taskorbit`, 7-day retention).

## What's inside the container

| Layer | Detail |
|---|---|
| Base | `node:20-alpine` (multi-stage: deps stage, then runtime stage) |
| App | Express 4, one file `app.js` — no database, no build step |
| User | Runs as non-root `node` |
| Port | 8000 (`PORT` env) |
| Health | `HEALTHCHECK` + ECS container health check on `GET /health` |
| Size | Small — only production deps, `.dockerignore` drops tests, Terraform, CI files |

## AWS resources (Terraform)

| Resource | Purpose |
|---|---|
| VPC `10.0.0.0/16` + 2 public subnets | Network for the ALB and tasks (no NAT Gateway — keeps cost down) |
| Internet Gateway + public route table | Internet access for ALB and tasks |
| Security groups | ALB open on 80 from anywhere; tasks only on 8000 **from the ALB** |
| ECR repository `taskorbit` | Private image store, scan-on-push, keep last 10 images |
| ALB + target group + listener | HTTP :80 → tasks :8000, health check `/health` |
| ECS cluster + Fargate service | 2 tasks, deployment circuit breaker with automatic rollback |
| IAM execution + task roles | Pull images + write logs (execution); app permissions (task — empty today, ready for DynamoDB) |
| CloudWatch log group | `/ecs/taskorbit`, 7-day retention |

## Persistence — read this first

Todos live in a JSON file **inside the container**. That means:

- Data is **per-task** — two tasks do not share todos.
- Data is **ephemeral** — a redeploy or a task replacement wipes it.

That is fine for learning and demos. For real use, move storage out of the container
(the `taskorbit-ecs-task-role` already exists for exactly this):

## 🛣️ Future roadmap

| Step | What | Why |
|---|---|---|
| 1 | **DynamoDB** for todos (on-demand, pay-per-request) | Shared, persistent storage across tasks; no servers |
| 2 | **HTTPS on the ALB** (ACM certificate + listener :443) | Real production traffic needs TLS |
| 3 | **Private subnets + NAT / VPC endpoints** | Tasks no longer need public IPs |
| 4 | **Amazon Cognito** (or any OIDC login) | Per-user todos instead of one shared list |
| 5 | **CloudFront + WAF** in front of the ALB | CDN caching for the static UI, edge protection |
| 6 | **ECS Service Auto Scaling** (target-tracking on CPU / ALB request count) | Handle traffic spikes automatically |
| 7 | **AWS CodePipeline / GitHub Actions environments** | Staging → production with approval gates |
| 8 | **OpenTelemetry → CloudWatch / X-Ray** | Traces across ALB → ECS, real observability |
| 9 | **Multi-region** (Route 53 latency routing) | Global users, disaster recovery |

Each step is independent — add them one at a time, in this order, and the app code barely changes.
