pipeline {
  agent any

  options {
    timestamps()
    buildDiscarder(logRotator(numToKeepStr: '20', artifactNumToKeepStr: '10'))
    timeout(time: 45, unit: 'MINUTES')
    disableConcurrentBuilds()
    ansiColor('xterm')
  }

  parameters {
    booleanParam(name: 'DEPLOY_STACK', defaultValue: true, description: 'Desplegar app + Prometheus + Grafana con Docker Compose')
    booleanParam(name: 'RUN_DAST', defaultValue: true, description: 'Ejecutar OWASP ZAP contra el entorno desplegado')
    choice(name: 'ZAP_MODE', choices: ['baseline', 'full'], description: 'Tipo de escaneo ZAP (full solo en staging)')
    string(name: 'APP_URL', defaultValue: 'http://127.0.0.1:3000', description: 'URL de la app para smoke test')
  }

  environment {
    NODE_ENV = 'test'
    JWT_SECRET = credentials('securenotes-jwt-secret')
    CSRF_SECRET = credentials('securenotes-csrf-secret')
    GRAFANA_ADMIN_PASSWORD = credentials('securenotes-grafana-admin')
    COMPOSE_PROJECT_NAME = 'securenotes'
  }

  stages {
    stage('Preparacion') {
      steps {
        sh '''
          set -eux
          node --version
          npm --version
          docker --version
          docker compose version
          mkdir -p reports/dependency reports/zap
        '''
      }
    }

    stage('Instalacion de dependencias') {
      steps {
        dir('app') {
          sh 'npm ci --no-audit --no-fund'
        }
      }
    }

    stage('SCA - Auditoria de dependencias') {
      steps {
        sh '''
          set -eux
          (cd app && npm audit --json > ../reports/dependency/npm-audit.json) || true
          node scripts/audit-gate.mjs reports/dependency/npm-audit.json security/audit-allowlist.json
        '''
      }
    }

    stage('SAST - ESLint + Semgrep + Gitleaks') {
      steps {
        dir('app') {
          sh 'npm run lint'
        }
        sh '''
          set -eux
          docker run --rm -v "$WORKSPACE:/src" -w /src \
            semgrep/semgrep:latest semgrep scan \
            --config=p/owasp-top-ten --config=p/nodejs --config=p/secrets \
            --severity=ERROR --error \
            --json --output=reports/semgrep.json app/src
        '''
        sh '''
          set -eux
          docker run --rm -v "$WORKSPACE:/repo" \
            zricethezav/gitleaks:latest detect \
            --source=/repo --config=/repo/.gitleaks.toml \
            --report-format=json --report-path=/repo/reports/gitleaks.json \
            --exit-code=1
        '''
      }
    }

    stage('Pruebas unitarias y de seguridad') {
      steps {
        dir('app') {
          sh 'npm run test:ci'
        }
      }
    }

    stage('Build imagen Docker') {
      steps {
        sh '''
          set -eux
          docker build -t securenotes:${BUILD_NUMBER} -t securenotes:staging .
          docker image inspect securenotes:${BUILD_NUMBER} > /dev/null
        '''
      }
    }

    stage('Escaneo de imagen con Trivy') {
      steps {
        sh '''
          set -eux
          docker run --rm \
            -v /var/run/docker.sock:/var/run/docker.sock \
            aquasec/trivy:0.58.0 image \
            --severity HIGH,CRITICAL --ignore-unfixed \
            --exit-code 1 --format table \
            securenotes:${BUILD_NUMBER}
        '''
      }
    }

    stage('Despliegue en staging') {
      when { expression { params.DEPLOY_STACK } }
      steps {
        sh '''
          set -eux
          docker compose down -v --remove-orphans || true
          docker compose up -d --build
          node scripts/wait-for.mjs http://127.0.0.1:3000/healthz 120
          SMOKE_BASE_URL=${APP_URL} node scripts/smoke-test.mjs
        '''
      }
    }

    stage('DAST - OWASP ZAP') {
      when { expression { params.DEPLOY_STACK && params.RUN_DAST } }
      steps {
        sh 'node scripts/zap-scan.mjs ${ZAP_MODE}'
      }
    }

    stage('Verificacion de monitoreo') {
      when { expression { params.DEPLOY_STACK } }
      steps {
        sh '''
          set -eux
          node scripts/wait-for.mjs http://127.0.0.1:9090/-/ready 120
          node scripts/wait-for.mjs http://127.0.0.1:3001/api/health 120
          curl -fsS http://127.0.0.1:9090/api/v1/targets | grep -q "securenotes"
          curl -fsS http://127.0.0.1:3000/metrics | grep -q "security_events_total"
          curl -fsS http://127.0.0.1:3001/api/health
        '''
      }
    }
  }

  post {
    always {
      junit allowEmptyResults: true, testResults: 'reports/junit.xml'
      publishHTML(target: [
        allowMissing: true,
        alwaysLinkToLastBuild: true,
        keepAll: true,
        reportDir: 'reports/zap',
        reportFiles: 'zap-report.html',
        reportName: 'OWASP ZAP - Reporte DAST'
      ])
      archiveArtifacts(artifacts: 'reports/**', allowEmptyArchive: true, fingerprint: true)
    }
    failure {
      sh 'docker compose logs --tail=200 > reports/docker-compose.log 2>&1 || true'
      archiveArtifacts(artifacts: 'reports/docker-compose.log', allowEmptyArchive: true)
    }
  }
}
