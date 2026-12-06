pipeline {
    agent any
    environment {
        AWS_REGION  = 'ap-south-1'
        ECR_REPO    = 'taskorbit'
        ECS_CLUSTER = 'taskorbit-cluster'
        ECS_SERVICE = 'taskorbit-service'
        AWS_ACCOUNT = credentials('aws-account-id')   // Jenkins "Secret text"
        IMAGE_TAG   = "${env.BUILD_NUMBER}"
    }
    stages {
        stage('Test') {
            steps { sh 'npm install && npm test' }
        }
        stage('Docker Build') {
            steps { sh 'docker build -t $ECR_REPO:$IMAGE_TAG .' }
        }
        stage('Push to ECR') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'aws-creds',
                        usernameVariable: 'AWS_ACCESS_KEY_ID', passwordVariable: 'AWS_SECRET_ACCESS_KEY')]) {
                    sh '''
                      REGISTRY=$AWS_ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
                      aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $REGISTRY
                      docker tag $ECR_REPO:$IMAGE_TAG $REGISTRY/$ECR_REPO:$IMAGE_TAG
                      docker tag $ECR_REPO:$IMAGE_TAG $REGISTRY/$ECR_REPO:latest
                      docker push $REGISTRY/$ECR_REPO:$IMAGE_TAG
                      docker push $REGISTRY/$ECR_REPO:latest
                    '''
                }
            }
        }
        stage('Deploy to ECS') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'aws-creds',
                        usernameVariable: 'AWS_ACCESS_KEY_ID', passwordVariable: 'AWS_SECRET_ACCESS_KEY')]) {
                    sh '''
                      aws ecs update-service --cluster $ECS_CLUSTER --service $ECS_SERVICE \
                        --force-new-deployment --region $AWS_REGION
                      aws ecs wait services-stable --cluster $ECS_CLUSTER --services $ECS_SERVICE --region $AWS_REGION
                    '''
                }
            }
        }
    }
}
