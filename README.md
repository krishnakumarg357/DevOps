# Cloud & DevOps Engineering Portfolio

Hands-on projects demonstrating AWS infrastructure provisioning, Infrastructure as Code, cloud automation, CI/CD, containers, Kubernetes and configuration management.

## Featured projects

| Project | Focus | Stack |
|---|---|---|
| [AWS Infrastructure Provisioning & Automation](projects/aws-infrastructure-automation/README.md) | Build AWS networking and compute with Terraform; automate inventory with Python/Boto3; validate infrastructure changes in Jenkins | AWS, Terraform, IAM, VPC, EC2, S3, Python, Boto3, Jenkins |
| [CI/CD, Containers & Configuration Management](projects/cicd-containers-configuration-management/README.md) | Build and publish a container image, deploy to Kubernetes, and configure Linux hosts with Ansible | Git, Jenkins, Docker, Kubernetes, Ansible, Linux |

## How to use this portfolio

1. Open a project README.
2. Follow its prerequisites and numbered implementation phases.
3. Commit each milestone to Git with a meaningful message.
4. Add your own architecture diagram, terminal output and screenshots to that project's `docs/` folder.
5. Record issues you encountered and how you diagnosed and fixed them.

## Safety

- Never commit AWS access keys, passwords, kubeconfig files, private keys, `.env` files or Jenkins secrets.
- Use a dedicated AWS lab account, least-privilege IAM and budget alerts.
- Review Terraform plans before applying.
- Destroy lab infrastructure when it is not needed. NAT Gateways, public IPv4 addresses, EC2 and EBS can incur charges.
- These projects are learning templates. Test and adapt them in a non-production environment before using them elsewhere.

## Portfolio evidence checklist

- [ ] Architecture diagram and explanation
- [ ] Successful Terraform plan/apply and destroy
- [ ] Boto3 inventory report
- [ ] Jenkins pipeline run
- [ ] Docker image build and registry push
- [ ] Kubernetes rollout and service test
- [ ] Ansible playbook run and idempotency check
- [ ] Troubleshooting notes and lessons learned
