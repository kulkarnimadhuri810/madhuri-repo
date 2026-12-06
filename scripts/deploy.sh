#!/usr/bin/env bash
# Manual build -> push to ECR -> redeploy ECS service.
set -euo pipefail
REGION="${AWS_REGION:-ap-south-1}"
REPO="${ECR_REPO:-taskorbit}"
CLUSTER="${ECS_CLUSTER:-taskorbit-cluster}"
SERVICE="${ECS_SERVICE:-taskorbit-service}"
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGISTRY="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"
TAG="${1:-$(date +%Y%m%d%H%M%S)}"

aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"
docker build -t "$REPO:$TAG" .
docker tag "$REPO:$TAG" "$REGISTRY/$REPO:$TAG"
docker tag "$REPO:$TAG" "$REGISTRY/$REPO:latest"
docker push "$REGISTRY/$REPO:$TAG"
docker push "$REGISTRY/$REPO:latest"
aws ecs update-service --cluster "$CLUSTER" --service "$SERVICE" --force-new-deployment --region "$REGION" >/dev/null
echo "Deployed $REGISTRY/$REPO:$TAG - waiting for stability..."
aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE" --region "$REGION"
echo "Done."
