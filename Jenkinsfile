// MAISON ÉCLAT — build, publish, deploy.
//
// Flow: lint and compile on the agent → build the production image → push it to
// ECR under the commit SHA → tell the EC2 host to pull that exact tag and swap
// containers → verify the live site answers.
//
// Deploying by immutable SHA rather than `latest` is deliberate: it makes a
// deploy reproducible and a rollback a matter of naming an older tag.

pipeline {
  agent any

  options {
    timestamps()
    // Two concurrent deploys would race for the same container name.
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
    timeout(time: 30, unit: 'MINUTES')
  }

  parameters {
    string(
      name: 'ECR_REPO',
      defaultValue: '',
      description: 'ECR repository URL — `terraform output -raw ecr_repository_url`. Leave EMPTY to build locally without pushing, which is useful before the AWS side exists.'
    )
    string(
      name: 'DEPLOY_HOST',
      defaultValue: '',
      description: 'Public IP of the EC2 host — `terraform output -raw public_ip`'
    )
    string(
      name: 'AWS_REGION',
      defaultValue: 'ap-south-1',
      description: 'Region holding the ECR repository'
    )
    booleanParam(
      name: 'DEPLOY',
      defaultValue: true,
      description: 'Untick to build and push without touching the running site'
    )
  }

  environment {
    IMAGE_TAG = "${env.GIT_COMMIT ? env.GIT_COMMIT.take(12) : env.BUILD_NUMBER}"
  }

  stages {

    stage('Checkout') {
      steps {
        checkout scm
        script {
          // GIT_COMMIT is not populated until after checkout on some setups.
          env.IMAGE_TAG = sh(
            script: 'git rev-parse --short=12 HEAD',
            returnStdout: true
          ).trim()

          // With no ECR repository given, tag locally instead. That lets the
          // whole verify-and-build path run before any AWS resource exists —
          // a pipeline you cannot execute until the infrastructure is up is a
          // pipeline you cannot debug.
          env.IMAGE_NAME = params.ECR_REPO?.trim() ? params.ECR_REPO.trim() : 'eclat-perfume-shop'
          env.WILL_PUSH  = params.ECR_REPO?.trim() ? 'yes' : 'no'

          echo "Building ${env.IMAGE_NAME}:${env.IMAGE_TAG}  (push: ${env.WILL_PUSH})"
        }
      }
    }

    stage('Install') {
      steps {
        // `npm ci` over `npm install`: reproducible, and it fails loudly if the
        // lockfile and package.json have drifted.
        sh 'npm ci'
      }
    }

    stage('Verify') {
      // Cheap checks first — no point building an image from code that fails
      // to compile.
      parallel {
        stage('Lint') {
          steps { sh 'npm run lint' }
        }
        stage('Typecheck & build') {
          steps { sh 'npm run build' }
        }
      }
    }

    stage('Image') {
      steps {
        withCredentials([
          string(credentialsId: 'supabase-url',      variable: 'SUPABASE_URL_VAL'),
          string(credentialsId: 'supabase-anon-key', variable: 'SUPABASE_ANON_VAL')
        ]) {
          // The Supabase browser credentials are compiled into the bundle, so
          // they must be present here. Both are public by design — protected by
          // Row Level Security. The service-role key is NOT passed in.
          sh '''
            set -eu
            docker build \
              --build-arg VITE_SUPABASE_URL="$SUPABASE_URL_VAL" \
              --build-arg VITE_SUPABASE_ANON_KEY="$SUPABASE_ANON_VAL" \
              -t "${IMAGE_NAME}:${IMAGE_TAG}" \
              -t "${IMAGE_NAME}:latest" \
              .
          '''
        }
      }
    }

    stage('Push') {
      when { expression { return params.ECR_REPO?.trim() } }
      steps {
        withCredentials([usernamePassword(
          credentialsId: 'aws-credentials',
          usernameVariable: 'AWS_ACCESS_KEY_ID',
          passwordVariable: 'AWS_SECRET_ACCESS_KEY'
        )]) {
          sh '''
            set -eu
            registry="${IMAGE_NAME%%/*}"
            aws ecr get-login-password --region "$AWS_REGION" \
              | docker login --username AWS --password-stdin "$registry"
            docker push "${IMAGE_NAME}:${IMAGE_TAG}"
            docker push "${IMAGE_NAME}:latest"
          '''
        }
      }
    }

    stage('Deploy') {
      when {
        expression { return params.DEPLOY && params.DEPLOY_HOST?.trim() && params.ECR_REPO?.trim() }
      }
      steps {
        sshagent(credentials: ['ec2-ssh-key']) {
          // The host pulls from ECR using its own IAM instance role, so no AWS
          // credentials travel over this connection.
          sh '''
            set -eu
            ssh -o StrictHostKeyChecking=accept-new \
                ec2-user@"$DEPLOY_HOST" \
                "sudo /opt/eclat/deploy.sh ${IMAGE_NAME}:${IMAGE_TAG}"
          '''
        }
      }
    }

    stage('Smoke test') {
      when {
        expression { return params.DEPLOY && params.DEPLOY_HOST?.trim() && params.ECR_REPO?.trim() }
      }
      steps {
        // deploy.sh already health-checks from inside the box; this proves the
        // site is reachable from outside it, through the security group.
        sh '''
          set -eu
          for i in $(seq 1 15); do
            if curl -fsS "http://${DEPLOY_HOST}/api/health"; then
              echo
              echo "Live: http://${DEPLOY_HOST}"
              exit 0
            fi
            sleep 4
          done
          echo "Site did not answer from outside the host" >&2
          exit 1
        '''
      }
    }
  }

  post {
    always {
      // Build agents accumulate images fast; a 20 GB disk disappears quietly.
      sh 'docker image prune -f --filter "until=168h" || true'
      cleanWs()
    }
    success {
      echo(env.WILL_PUSH == 'yes'
        ? "✅ ${env.IMAGE_NAME}:${env.IMAGE_TAG} built and pushed"
        : "✅ ${env.IMAGE_NAME}:${env.IMAGE_TAG} built locally (no ECR_REPO given, so nothing was pushed)")
    }
    failure { echo "❌ Build failed — the previous version is still serving (deploy.sh rolls back)." }
  }
}
