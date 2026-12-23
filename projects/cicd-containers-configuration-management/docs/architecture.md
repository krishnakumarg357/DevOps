# CI/CD, Containers and Configuration Management — Architecture Guide

Mermaid diagrams render inside GitHub. They describe the starter learning pipeline and its boundaries.

## 1. System architecture

```mermaid
flowchart TB
  Dev[Developer] -->|commit / push| Git[GitHub]
  Git -->|webhook| JC[Jenkins controller]
  JC --> Agent[Jenkins build agent]
  Agent --> Checkout[Checkout source]
  Checkout --> Test[Run Node tests]
  Test --> DockerBuild[Build Docker image]
  DockerBuild --> Scan[Optional image and dependency scan]
  Scan --> Registry[Container registry]
  Registry --> Deploy[Approved deployment stage]
  Deploy --> K8s[Kubernetes API]
  K8s --> Pods[Deployment-managed Pods]
  Pods --> Service[ClusterIP Service]
  Service --> Client[Port-forward / ingress client]
  Ansible[Ansible control node] -->|SSH| VM[Separate Ubuntu VM]
```

The Ansible VM is a separate configuration-management target. It is not the Kubernetes worker node and is not part of the sample app deployment path.

## 2. CI pipeline sequence

```mermaid
sequenceDiagram
  participant Dev as Developer
  participant Git as GitHub
  participant Jen as Jenkins
  participant Reg as Container registry
  participant K as Kubernetes
  Dev->>Git: Push commit
  Git->>Jen: Webhook event
  Jen->>Jen: Checkout commit
  Jen->>Jen: Run automated tests
  Jen->>Jen: Build tagged image
  Jen->>Reg: Authenticate and push image
  Jen->>Dev: Request deployment approval
  Dev->>Jen: Approve protected deployment
  Jen->>K: Update Deployment image
  K->>Reg: Pull image if not present
  K->>K: Create/replace Pods
  K-->>Jen: Rollout status
```

## 3. Kubernetes workload layout

```mermaid
flowchart TB
  User[Local tester] -->|localhost:8080| PF[kubectl port-forward]
  PF --> SVC[Service devops-demo :80]
  SVC -->|selects app=devops-demo| P1[Pod replica 1]
  SVC -->|selects app=devops-demo| P2[Pod replica 2]
  subgraph Pod1["Pod 1"]
    C1[Container :3000]
    R1[Readiness and liveness probes]
  end
  subgraph Pod2["Pod 2"]
    C2[Container :3000]
    R2[Readiness and liveness probes]
  end
  P1 --- Pod1
  P2 --- Pod2
```

The Deployment owns the ReplicaSet and Pods. The Service selects Pods by label. The readiness probe controls whether a Pod is eligible to receive Service traffic; the liveness probe helps Kubernetes decide when to restart an unhealthy container.

## 4. Container build lifecycle

```mermaid
flowchart LR
  Source[Application source] --> Dockerfile[Dockerfile]
  Dockerfile --> Build[Docker build]
  Build --> Image[Versioned image]
  Image --> Run[Container runtime]
  Run --> Port[Container port 3000]
  Port --> Health[/health endpoint]
```

The sample image runs Node as a non-root user. For more robust builds, pin the base image by digest, use lockfiles, scan packages and image layers, generate an SBOM, and promote the same immutable image between environments.

## 5. Ansible configuration flow

```mermaid
sequenceDiagram
  participant Operator as Operator
  participant Control as Ansible control node
  participant SSH as SSH
  participant Host as Ubuntu target
  Operator->>Control: Run ansible-playbook
  Control->>SSH: Connect with configured identity
  SSH->>Host: Execute Ansible modules
  Host-->>Control: Return changed/ok/failed result
  Control-->>Operator: Play recap
  Operator->>Control: Run playbook again
  Control->>Host: Reconcile declared state
  Host-->>Control: No changes if already compliant
```

Ansible is agentless for this Linux SSH example. Modules such as `apt` and `service` are preferred over ad-hoc shell commands because they can be idempotent.

## 6. Failure isolation map

```mermaid
flowchart TD
  Failure[Deployment not healthy] --> Build{Image built?}
  Build -->|No| CI[Inspect Jenkins test/build logs]
  Build -->|Yes| Registry{Image available?}
  Registry -->|No| Auth[Check tag, push result and registry credentials]
  Registry -->|Yes| Pod{Pod running?}
  Pod -->|No| Events[Describe Pod and inspect events]
  Pod -->|Yes| Ready{Readiness probe passing?}
  Ready -->|No| Health[Check app path, port and logs]
  Ready -->|Yes| Service{Service endpoints present?}
  Service -->|No| Selector[Check Service selector and Pod labels]
  Service -->|Yes| Network[Check port-forward, ingress and network]
  CI --> Fix[Correct root cause and rerun]
  Auth --> Fix
  Events --> Fix
  Health --> Fix
  Selector --> Fix
  Network --> Fix
```

## 7. Security boundaries

- Jenkins agents should be isolated and have only the permissions required for the job.
- Never mount an unrestricted Docker socket into untrusted jobs.
- Store registry tokens and cluster credentials in Jenkins Credentials or an approved secret manager.
- Give deployment identities namespace-scoped RBAC where possible.
- Avoid embedding secrets in Docker build arguments, image layers or logs.
- Protect main branch and require review for deployment changes.
- Use immutable image tags and record the source commit.
- Do not commit kubeconfig, private SSH keys or real Ansible inventory files.

## 8. Extension exercises

1. Add a Docker Compose file for local development.
2. Add a registry image scan and dependency scan stage.
3. Add Kubernetes ConfigMap and Secret examples using dummy values only.
4. Add resource requests/limits and a PodDisruptionBudget exercise.
5. Add an Ingress controller and TLS in a disposable cluster.
6. Add a Helm chart or Kustomize overlay for dev/staging.
7. Add a rollback stage and deployment notification.
8. Extend the Ansible role to configure users, SSH hardening and Nginx virtual hosts.

## 9. Diagram accuracy notes

These diagrams show the intended architecture. The local Minikube cluster, registry credentials, Jenkins agent tools and network access must be configured by the learner. A green Jenkins build alone is not sufficient: verify the running Pods and call the application's health endpoint.
