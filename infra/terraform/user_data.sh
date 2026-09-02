#!/bin/bash
# Bootstraps the EC2 host. Runs once, as root, on first boot.
#
# This prepares the machine to RUN containers; it does not deploy the app.
# Jenkins does that by calling /opt/eclat/deploy.sh with an image reference.
set -euxo pipefail

dnf update -y
dnf install -y docker

systemctl enable --now docker
usermod -aG docker ec2-user

install -d -m 0755 /opt/eclat

# Runtime secrets live here, NOT in Terraform state and NOT in the image.
# Created empty and locked down; you populate it once, by hand:
#   ssh ec2-user@<ip> 'sudo tee /opt/eclat/.env > /dev/null' < .env.production
touch /opt/eclat/.env
chmod 600 /opt/eclat/.env
chown ec2-user:ec2-user /opt/eclat/.env

# ── Deploy script ─────────────────────────────────────────────────────────
# Pulls an image, swaps the running container for it, and rolls back if the new
# one fails its health check — so a bad build degrades to "still on the old
# version" rather than "site down".
cat > /opt/eclat/deploy.sh <<'DEPLOY'
#!/bin/bash
set -euo pipefail

IMAGE="$${1:?usage: deploy.sh <image-uri>}"
REGION="${aws_region}"
APP_PORT="${app_port}"
CONTAINER="eclat"
REGISTRY="$${IMAGE%%/*}"

echo "==> Authenticating to ECR ($$REGISTRY)"
aws ecr get-login-password --region "$$REGION" \
  | docker login --username AWS --password-stdin "$$REGISTRY"

echo "==> Pulling $$IMAGE"
docker pull "$$IMAGE"

# Remember what is running now, so we can put it back if the new image is bad.
PREVIOUS="$$(docker inspect --format='{{.Config.Image}}' "$$CONTAINER" 2>/dev/null || true)"

start_container() {
  docker rm -f "$$CONTAINER" >/dev/null 2>&1 || true
  docker run -d \
    --name "$$CONTAINER" \
    --restart unless-stopped \
    -p 80:"$$APP_PORT" \
    --env-file /opt/eclat/.env \
    --log-opt max-size=10m --log-opt max-file=3 \
    "$$1" >/dev/null
}

echo "==> Starting $$IMAGE"
start_container "$$IMAGE"

echo "==> Waiting for health"
for i in $$(seq 1 30); do
  if curl -fsS "http://127.0.0.1/api/health" >/dev/null 2>&1; then
    echo "==> Healthy"
    # Reclaim disk from superseded images; a 20 GB root fills up fast otherwise.
    docker image prune -af --filter "until=168h" >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 2
done

echo "!! New image failed its health check" >&2
docker logs --tail 50 "$$CONTAINER" >&2 || true

if [ -n "$$PREVIOUS" ] && [ "$$PREVIOUS" != "$$IMAGE" ]; then
  echo "==> Rolling back to $$PREVIOUS" >&2
  start_container "$$PREVIOUS"
fi
exit 1
DEPLOY

chmod 755 /opt/eclat/deploy.sh
chown ec2-user:ec2-user /opt/eclat/deploy.sh

echo "eclat: host bootstrap complete"
