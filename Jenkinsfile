
pipeline {
    agent any
 stages {

        stage('Checkout') {
    steps {
        git branch: 'master',
            credentialsId: 'd56d0f7e-0536-44c0-8a5f-3e9ae8ec2fb1', // Replace with the ID you set in Step 2
            url: 'https://github.com/anushagr009/PW_PlaywithWeb.git'
    }
}

        stage('Install Dependencies') {
            steps {
                bat 'node --version'
                bat 'npm --version'
                bat 'npm ci'
            }
        }

        stage('Install Playwright Browser') {
            steps {
                bat 'npx playwright install chromium'
            }
        }

        stage('Run Playwright Tests') {
            steps {
                bat 'npx playwright test'
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'playwright-report/**, test-results/**',
                allowEmptyArchive: true
        }

        success {
            echo 'Playwright tests completed successfully!'
        }

        failure {
            echo 'Playwright tests failed. Check the console and reports.'
        }
    }
}