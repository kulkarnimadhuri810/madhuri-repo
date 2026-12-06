#!/usr/bin/env bash
# Build the TaskOrbit image and push it to ECR.
# Use this BEFORE the first `terraform apply` — the ECS service needs
# an image to exist before it can start. Afterwards use ./scripts/deploy.sh.
set -euo pipefail
REGION="${AWS_REGION:-ap-south-1}"
REPO="${ECR_REPO:-taskorbit}"
TAG="${1:-latest}"

ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGISTRY="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"

aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"
docker build -t "$REPO:$TAG" .
docker tag "$REPO:$TAG" "$REGISTRY/$REPO:$TAG"
docker push "$REGISTRY/$REPO:$TAG"
echo "Pushed $REGISTRY/$REPO:$TAG"
