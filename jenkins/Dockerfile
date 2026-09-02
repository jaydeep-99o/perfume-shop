# Jenkins controller with everything the pipeline shells out to.
#
# The alternative — running each stage inside a `docker.image(...).inside {}`
# block — is cleaner in principle but fights Docker Desktop's path translation
# on Windows. Baking the tools in is boring and it works.

FROM jenkins/jenkins:lts-jdk21

USER root

ARG NODE_MAJOR=24
ARG TARGETARCH=amd64

RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        ca-certificates curl gnupg lsb-release unzip git openssh-client; \
    install -m 0755 -d /etc/apt/keyrings; \
    \
    # Docker CLI only — the daemon comes from the mounted host socket.
    curl -fsSL https://download.docker.com/linux/debian/gpg \
        | gpg --dearmor -o /etc/apt/keyrings/docker.gpg; \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/debian $(lsb_release -cs) stable" \
        > /etc/apt/sources.list.d/docker.list; \
    \
    # HashiCorp, for Terraform.
    curl -fsSL https://apt.releases.hashicorp.com/gpg \
        | gpg --dearmor -o /etc/apt/keyrings/hashicorp.gpg; \
    echo "deb [signed-by=/etc/apt/keyrings/hashicorp.gpg] \
https://apt.releases.hashicorp.com $(lsb_release -cs) main" \
        > /etc/apt/sources.list.d/hashicorp.list; \
    \
    # NodeSource, for the lint/build stages.
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
        | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg; \
    echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] \
https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
        > /etc/apt/sources.list.d/nodesource.list; \
    \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        docker-ce-cli docker-buildx-plugin docker-compose-plugin \
        terraform nodejs; \
    rm -rf /var/lib/apt/lists/*

# AWS CLI v2 — not in Debian's repos, so straight from Amazon.
RUN set -eux; \
    arch="$(dpkg --print-architecture)"; \
    case "$arch" in \
        amd64) awsarch=x86_64 ;; \
        arm64) awsarch=aarch64 ;; \
        *) echo "unsupported arch: $arch" >&2; exit 1 ;; \
    esac; \
    curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-${awsarch}.zip" -o /tmp/awscli.zip; \
    unzip -q /tmp/awscli.zip -d /tmp; \
    /tmp/aws/install; \
    rm -rf /tmp/aws /tmp/awscli.zip; \
    aws --version

# Skip the setup wizard — security and config come from casc.yaml instead.
# These two lines belong together: disabling the wizard WITHOUT the JCasC file
# leaves Jenkins with no security realm at all.
ENV JAVA_OPTS="-Djenkins.install.runSetupWizard=false"
ENV CASC_JENKINS_CONFIG=/var/jenkins_home/casc.yaml

COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt

# Copied into the ref/ tree so it is seeded into the (volume-backed) home on
# first start, rather than being masked by the volume mount.
COPY casc.yaml /usr/share/jenkins/ref/casc.yaml

# Left as root so the mounted /var/run/docker.sock is writable. Acceptable for
# a local build box; a shared Jenkins should instead run as `jenkins` with that
# user added to the host's docker group.
USER root
