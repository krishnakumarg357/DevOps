# Project 02 — CI/CD, Containers & Configuration Management

## Objective

Create a small application delivery workflow: Git push triggers Jenkins, Jenkins tests and builds a Docker image, pushes it to a registry, deploys it to Kubernetes, and Ansible configures a Linux host.

## Delivery flow

```text
Developer -> GitHub -> Jenkins
                       |
                 Test application
                       |
                 Build Docker image
                       |
                 Push image to registry
                       |
                 Deploy to Kubernetes
                       |
                 Verify rollout and service
                       
Ansible -> Configure Linux host / install prerequisites
```

## Prerequisites

- Linux machine or VM
- Git, Docker Engine and Docker Compose plugin
- Jenkins with Docker CLI, kubectl and access to the target cluster
- Minikube or another Kubernetes cluster
- Ansible on the control node and SSH access to a disposable Ubuntu VM
- Container registry account (Docker Hub or GHCR)

Do not expose Jenkins, Docker socket or Kubernetes API to the public internet. Use a disposable lab environment and scoped credentials.

## Repository layout

```text
projects/cicd-containers-configuration-management/
├── README.md
├── app/
│   ├── server.js
│   └── package.json
├── Dockerfile
├── .dockerignore
├── k8s/
│   ├── deployment.yaml
│   └── service.yaml
├── jenkins/
│   └── Jenkinsfile
└── ansible/
    ├── inventory.ini.example
    └── configure-server.yml
```

## Step 1 — Prepare Linux

```bash
sudo apt update
sudo apt install -y git curl ca-certificates python3 python3-pip
```

Install Docker Engine, Jenkins, kubectl, Minikube and Ansible from their official installation guides for your distribution. Verify each installation:

```bash
git --version
docker version
kubectl version --client
minikube version
ansible --version
```

## Step 2 — Run the application locally

```bash
cd projects/cicd-containers-configuration-management/app
npm install
npm start
```

Test the health endpoint:

```bash
curl http://localhost:3000/health
```

## Step 3 — Build and test the container

From the project root:

```bash
docker build -t devops-demo:local .
docker run --rm -p 3000:3000 devops-demo:local
curl http://localhost:3000/health
```

In another terminal, stop the container with Ctrl+C. Review the Dockerfile and explain why the process runs as a non-root user.

## Step 4 — Start Kubernetes

For a local Minikube lab:

```bash
minikube start --driver=docker
kubectl get nodes
kubectl get namespaces
```

Load the local image:

```bash
minikube image load devops-demo:local
```

Apply the manifests:

```bash
kubectl apply -f k8s/
kubectl rollout status deployment/devops-demo
kubectl get pods -o wide
kubectl get services
```

Access the app:

```bash
kubectl port-forward service/devops-demo 8080:80
curl http://localhost:8080/health
```

## Step 5 — Configure a Linux server with Ansible

Create a disposable Ubuntu VM. Copy `ansible/inventory.ini.example` to `inventory.ini` and replace the host, username and key path. Keep the real inventory and private key out of Git.

```bash
ansible -i ansible/inventory.ini all -m ping
ansible-playbook -i ansible/inventory.ini ansible/configure-server.yml --check
ansible-playbook -i ansible/inventory.ini ansible/configure-server.yml
```

Run the playbook a second time and compare changes. A well-written playbook should be idempotent.

## Step 6 — Configure Jenkins

Install the required plugins and tools on a dedicated Jenkins agent: Git, Docker CLI, Node.js, kubectl and access to the cluster. Configure registry credentials in Jenkins Credentials; never put passwords in the Jenkinsfile.

Create a Multibranch Pipeline or Pipeline job pointing to this repository and the Jenkinsfile. Set environment variables for the image name and registry namespace. Configure a GitHub webhook if the Jenkins endpoint is securely reachable, or use SCM polling for a private lab.

The Jenkinsfile is a teaching template. Adapt registry login and kubeconfig binding to your Jenkins credentials and cluster. Restrict production deployment to protected branches and manual approval.

## Step 7 — Verify and troubleshoot

```bash
docker images
kubectl get deployments,pods,services
kubectl describe pod POD_NAME
kubectl logs deployment/devops-demo
kubectl rollout history deployment/devops-demo
ansible-playbook -i ansible/inventory.ini ansible/configure-server.yml --check
```

Practice:
- Docker build failure due to missing package or incorrect context
- Image pull failure due to wrong tag or registry authentication
- Pod in CrashLoopBackOff
- Service selector not matching pod labels
- Readiness/liveness probe failure
- Jenkins agent missing Docker or kubectl
- Ansible SSH authentication failure
- Ansible task not idempotent

## Step 8 — Clean up

```bash
kubectl delete -f k8s/
minikube stop
```

Remove the disposable VM and any unused images/registry tags when finished.

## Interview questions

1. What happens between a Git push and a Kubernetes rollout?
2. What is the difference between a Docker image and a container?
3. What is the difference between a Kubernetes Deployment, Pod and Service?
4. How do ConfigMaps and Secrets differ?
5. How do you troubleshoot CrashLoopBackOff and ImagePullBackOff?
6. What makes an Ansible playbook idempotent?
7. How should Jenkins credentials be stored and consumed?
8. How would you roll back a failed deployment?

## Evidence to add

Capture sanitized Jenkins stage results, Docker build output, Kubernetes pod/service status, a successful curl response and Ansible changed/ok recap. Add screenshots to `docs/evidence/` after creating that folder. Do not commit secrets, kubeconfig, SSH private keys or real inventory data.
