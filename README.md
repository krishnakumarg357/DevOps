# Cloud & DevOps Engineering Portfolio

Hands-on projects demonstrating AWS infrastructure provisioning, Infrastructure as Code, cloud automation, CI/CD, containers, Kubernetes and configuration management.

## Featured projects

| Project | Focus | Stack |
|---|---|---|
| [AWS Infrastructure Provisioning & Automation](projects/aws-infrastructure-automation/README.md) | AWS networking and compute with Terraform; Python/Boto3 automation; Jenkins-controlled infrastructure changes | AWS, Terraform, IAM, VPC, EC2, S3, Python, Boto3, Jenkins |
| [CI/CD, Containers & Configuration Management](projects/cicd-containers-configuration-management/README.md) | Jenkins delivery pipeline, Docker image build, Kubernetes deployment and Ansible host configuration | Git, Jenkins, Docker, Kubernetes, Ansible, Linux |
| [VM Server Monitoring Lab](projects/server-monitoring-lab/README.md) | Monitor Linux VM metrics and system logs in a VMware lab | Grafana, Prometheus, Loki, Alloy, Node Exporter, Docker Compose |

## Project architecture diagrams

Each project README contains rendered Mermaid architecture and workflow diagrams. Detailed component diagrams, network/data flows and troubleshooting guides are available in each project's `docs/` directory.

## How to use this portfolio

1. Open a project README.
2. Follow the prerequisites and numbered implementation phases.
3. Commit each milestone with a meaningful Git message.
4. Add your own architecture screenshots, terminal output and evidence to that project's `docs/evidence/` folder.
5. Record issues, root causes, fixes and lessons learned.

## Safety

- Never commit AWS access keys, passwords, kubeconfig files, private keys, `.env` files, Terraform state or Jenkins secrets.
- Use a dedicated AWS lab account, least-privilege IAM and budget alerts.
- Review Terraform plans before applying.
- Destroy lab infrastructure when it is not needed. NAT Gateways, public IPv4 addresses, EC2 and EBS can incur charges.
- These projects are learning templates, not production-ready reference architectures. Test and adapt them in a non-production environment.

## Portfolio evidence checklist

- [ ] Architecture diagram and explanation
- [ ] Successful Terraform plan/apply/destroy
- [ ] Boto3 inventory report
- [ ] Jenkins pipeline run
- [ ] Docker image build and registry push
- [ ] Kubernetes rollout and service test
- [ ] Ansible playbook run and idempotency check
- [ ] Troubleshooting notes and lessons learned
