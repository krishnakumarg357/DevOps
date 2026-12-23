# Project 02 — CI/CD, Containers & Configuration Management

[![Jenkins](https://img.shields.io/badge/CI%2FCD-Jenkins-D24939)](https://www.jenkins.io/) [![Docker](https://img.shields.io/badge/Containers-Docker-2496ED)](https://www.docker.com/) [![Kubernetes](https://img.shields.io/badge/Orchestration-Kubernetes-326CE5)](https://kubernetes.io/) [![Ansible](https://img.shields.io/badge/Configuration-Ansible-EE0000)](https://docs.ansible.com/)

## 1. Project overview

Build a complete learning delivery pipeline for a small Node.js HTTP application. Git changes trigger Jenkins; Jenkins tests the application, builds a Docker image, pushes the image to a registry, and deploys it to Kubernetes. Ansible separately configures a Linux VM to demonstrate repeatable host management.

**Learning outcomes**
- Understand source control, webhooks and CI pipeline stages.
- Build and run a container image safely.
- Publish versioned images to a registry.
- Deploy and expose workloads in Kubernetes.
- Use readiness/liveness probes and rollout status.
- Configure Linux hosts declaratively using Ansible.
- Diagnose failures across build, registry, cluster and host layers.

## 2. End-to-end architecture

See [detailed diagrams and component explanations](docs/architecture.md).

```mermaid
flowchart LR
  Dev[Developer] -->|Git push| GitHub[GitHub repository]
  GitHub -->|Webhook| Jenkins[Jenkins controller/agent]
  Jenkins --> Test[Run tests]
  Test --> Build[Build Docker image]
  Build --> Registry[Container registry]
  Registry --> Deploy[Deploy image to Kubernetes]
  Deploy --> K8s[Kubernetes cluster]
  K8s --> Verify[Rollout and health verification]
  Ansible[Ansible control node] -->|SSH and modules| VM[Linux application VM]
```

### Responsibility boundaries

| Tool | Responsibility |
|---|---|
| Git/GitHub | Version control, review and source trigger |
| Jenkins | Orchestrates repeatable pipeline stages |
| Node.js | Sample application and health endpoint |
| Docker | Packages application and runtime into an image |
| Registry | Stores versioned images |
| Kubernetes | Schedules and manages application Pods |
| Ansible | Configures a separate Linux host over SSH |

Ansible is not required to deploy the Kubernetes workload in this starter design. It is included as a parallel configuration-management exercise. This separation makes each tool's responsibility easier to understand.

## 3. Delivery and deployment flow

```mermaid
sequenceDiagram
  participant D as Developer
  participant G as GitHub
  participant J as Jenkins
  participant R as Registry
  participant K as Kubernetes
  D->>G: Push code
  G->>J: Webhook event
  J->>J: Checkout and test
  J->>J: Build image with unique tag
  J->>R: Authenticate and push image
  J->>K: Update Deployment image
  K->>K: Pull image and start Pods
  K-->>J: Rollout status
  J-->>D: Build/deployment result
```

## 4. Repository structure

```text
projects/cicd-containers-configuration-management/
├── README.md
├── app/
│   ├── server.js
│   ├── package.json
│   └── test/
│       └── health.test.js
├── Dockerfile
├── .dockerignore
├── jenkins/
│   └── Jenkinsfile
├── k8s/
│   ├── deployment.yaml
│   └── service.yaml
├── ansible/
│   ├── inventory.ini.example
│   └── configure-server.yml
└── docs/
    ├── architecture.md
    ├── troubleshooting.md
    └── evidence/
```

## 5. Prerequisites and safe lab setup

Use Linux Mint or an Ubuntu VM for the local lab. Install Git, Node.js 20+, Docker Engine, Jenkins, kubectl, Minikube and Ansible using the official instructions for your OS.

Verify:

```bash
git --version
node --version
npm --version
docker version
kubectl version --client
minikube version
ansible --version
```

Use a disposable cluster and VM. Do not expose Jenkins, the Docker socket or the Kubernetes API to the public internet. Store registry tokens and kubeconfig access in Jenkins Credentials or a suitable identity integration, never in Git.

## 6. Step-by-step implementation

### Step 1 — Clone the repository

```bash
git clone https://github.com/krishnakumarg357/DevOps.git
cd DevOps/projects/cicd-containers-configuration-management
```

### Step 2 — Run the sample application locally

```bash
cd app
npm test
npm start
```

In another terminal:

```bash
curl -i http://localhost:3000/health
```

Expected response: HTTP 200 and a small JSON health response. Stop the local app with Ctrl+C.

### Step 3 — Understand the Dockerfile

The Dockerfile uses a Node.js base image, copies only the application files, and runs the process as the non-root `node` user. This is a simple learning image; for a hardened production image, pin base images by digest, scan dependencies and image layers, minimize packages, and generate an SBOM.

Build and run:

```bash
docker build -t devops-demo:local .
docker run --rm -p 3000:3000 devops-demo:local
```

Test from another terminal:

```bash
curl http://localhost:3000/health
docker image ls
```

### Step 4 — Start Minikube

```bash
minikube start --driver=docker
kubectl get nodes
kubectl get namespaces
```

Load the local image into Minikube:

```bash
minikube image load devops-demo:local
```

### Step 5 — Deploy to Kubernetes

```bash
kubectl apply -f k8s/
kubectl rollout status deployment/devops-demo
kubectl get deployment,pods,services -o wide
```

The Deployment requests two replicas. The Service selects Pods using the `app: devops-demo` label and maps port 80 to container port 3000.

```bash
kubectl port-forward service/devops-demo 8080:80
```

In another terminal:

```bash
curl -i http://localhost:8080/health
```

### Step 6 — Practice Kubernetes operations

```bash
kubectl describe deployment devops-demo
kubectl describe pod POD_NAME
kubectl logs deployment/devops-demo
kubectl get endpointslices
kubectl rollout history deployment/devops-demo
kubectl scale deployment/devops-demo --replicas=3
kubectl get pods -o wide
```

Practice a controlled rollback by deploying a known-good earlier image tag and observing rollout status. Do not use a floating `latest` tag for repeatable deployments.

### Step 7 — Configure a Linux host with Ansible

Create a disposable Ubuntu VM with SSH access. Copy the example inventory to a local file and replace the sample address, username and key path. Keep the real inventory out of Git.

```bash
cp ansible/inventory.ini.example ansible/inventory.ini
ansible -i ansible/inventory.ini app_servers -m ping
ansible-playbook -i ansible/inventory.ini ansible/configure-server.yml --check
ansible-playbook -i ansible/inventory.ini ansible/configure-server.yml
```

Run the playbook again. The second run should normally report no changes for already-correct state. This is idempotency: repeated runs converge on the declared configuration.

### Step 8 — Configure Jenkins

Use a dedicated Jenkins agent that has the required tools and access to the learning cluster. Configure:
- GitHub repository/branch source.
- Webhook or secure SCM polling.
- Registry credential ID referenced by the Jenkinsfile.
- A kubeconfig/cluster identity available securely to the agent.
- Protected branch rules and manual deployment approval.

Update the Jenkinsfile's `IMAGE_NAME` to your registry namespace. The starter pipeline uses a credential ID called `container-registry`; create that credential in Jenkins. Adapt cluster authentication to your environment before running the deploy stage.

**Important pipeline design note:** the sample assumes the Kubernetes Deployment already exists from the initial `kubectl apply -f k8s/` exercise. It then updates the image tag. For a fresh cluster, add a bootstrap stage to apply the manifests and substitute the registry image in the Deployment.

### Step 9 — Validate the full workflow

1. Push a small application change to a feature branch.
2. Confirm Jenkins checks out the correct commit.
3. Confirm tests pass.
4. Confirm the Docker image is built.
5. Merge to the protected main branch.
6. Confirm the image is pushed using Jenkins credentials.
7. Approve the deployment.
8. Confirm Kubernetes rollout succeeds.
9. Run the health check through port-forwarding or your configured ingress.

## 7. Troubleshooting decision path

```mermaid
flowchart TD
  Start[Pipeline or app failure] --> Stage{Which layer failed?}
  Stage -->|Source/build| Build[Inspect Jenkins console and test output]
  Stage -->|Image| Img[Inspect docker build, tag and registry auth]
  Stage -->|Kubernetes| Pod[Check Pod status and describe events]
  Stage -->|Host config| Ansible[Run Ansible ping and playbook with -vvv]
  Build --> Fix[Correct issue and rerun]
  Img --> Fix
  Pod --> Logs[Inspect previous/current container logs and probes]
  Logs --> Fix
  Ansible --> Fix
  Fix --> Verify[Verify health endpoint and pipeline result]
```

## 8. Common failure scenarios

| Symptom | First investigation |
|---|---|
| Docker daemon unavailable | `systemctl status docker`, `docker info`, user group/session |
| Container exits | `docker logs`, command, port binding and environment |
| ImagePullBackOff | Image name/tag, registry auth, pull secret and network |
| CrashLoopBackOff | `kubectl logs --previous`, events, app startup and probes |
| Service has no endpoints | Compare Service selector with Pod labels |
| Readiness probe fails | Check path, port, app bind address and startup time |
| Jenkins cannot access Docker | Check agent environment and permissions; avoid unsafe socket exposure |
| Jenkins cannot access cluster | Check context, credentials, network and RBAC |
| Ansible SSH failure | Check host, username, key, permissions and sshd |
| Ansible always reports changes | Replace non-idempotent shell commands with Ansible modules |

See [troubleshooting guide](docs/troubleshooting.md).

## 9. Security and reliability checklist

- [ ] Registry token stored in Jenkins Credentials.
- [ ] Kubernetes access uses a dedicated identity with least privilege.
- [ ] Jenkins controller and agents are not publicly exposed without protection.
- [ ] Container runs as a non-root user.
- [ ] Image tags are immutable/versioned for deployment.
- [ ] Kubernetes resources have resource requests and limits.
- [ ] Readiness and liveness probes are configured and tested.
- [ ] No passwords, tokens, private keys or kubeconfig files committed.
- [ ] Ansible inventory and SSH private key remain local.
- [ ] Deployment is verified and rollback procedure is understood.

## 10. Cleanup

```bash
kubectl delete -f k8s/
minikube stop
```

Stop/remove the disposable VM and remove unused registry images if appropriate. Remove local containers and images when no longer needed.

## 11. Interview questions

1. Explain the stages from a Git push to a Kubernetes rollout.
2. What is the difference between an image and a container?
3. Why should a container process run as non-root?
4. What is the difference between a Pod, Deployment and Service?
5. What do readiness and liveness probes do?
6. How would you troubleshoot ImagePullBackOff and CrashLoopBackOff?
7. What is Ansible idempotency?
8. How should Jenkins store registry credentials?
9. How do you roll back a bad Kubernetes release?
10. Why use immutable image tags rather than `latest`?

## 12. Portfolio evidence

Add real, sanitized screenshots to `docs/evidence/` after completing the work:
- Local application health check.
- Docker build and running container.
- Jenkins pipeline stage view.
- Registry image/tag page.
- Kubernetes Deployment, Pods and Service.
- Successful rollout and health response.
- Ansible successful run and second idempotent run.

Do not fabricate evidence or claim a deployment is successful until you have executed and verified it.
