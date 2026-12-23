# Project 01 — AWS Infrastructure Provisioning & Automation

[![Terraform](https://img.shields.io/badge/IaC-Terraform-7B42BC)](https://developer.hashicorp.com/terraform) [![AWS](https://img.shields.io/badge/Cloud-AWS-orange)](https://aws.amazon.com/) [![Python](https://img.shields.io/badge/Automation-Python%20%2F%20Boto3-blue)](https://boto3.amazonaws.com/v1/documentation/api/latest/index.html)

## 1. Project overview

Provision a segmented AWS network and compute environment using Terraform, inspect cloud resources using Python/Boto3, and introduce a controlled Jenkins workflow for infrastructure changes.

**Learning outcomes**
- Design VPC networking across two Availability Zones.
- Understand public/private subnet routing, gateways and security groups.
- Provision EC2, IAM roles and private S3 storage using Terraform.
- Understand Terraform state, plans, drift and safe change management.
- Automate read-only cloud inventory with Boto3.
- Validate infrastructure changes in Jenkins before an approved apply.

**Important:** This is a learning lab, not a production-ready reference architecture. Start with the low-cost baseline. The private subnets intentionally have no NAT route in the initial implementation. Add NAT only as an optional costed exercise.

## 2. Architecture at a glance

See the expanded [architecture and flow diagrams](docs/architecture.md).

```mermaid
flowchart TB
  Dev[Engineer workstation] --> Git[Git repository]
  Git --> Jenkins[Jenkins pipeline]
  Jenkins --> Fmt[Format and validate]
  Fmt --> Plan[Terraform plan]
  Plan --> Approval{Manual approval}
  Approval -->|Approved| Apply[Terraform apply]
  Apply --> AWS[AWS account]
  AWS --> VPC[VPC 10.20.0.0/16]
  VPC --> Pub[Two public subnets]
  VPC --> Priv[Two private subnets]
  Pub --> EC2[Demo EC2 and Nginx]
  EC2 --> Role[EC2 instance profile]
  Role --> S3[Private encrypted S3 bucket]
  Py[Python and Boto3] -->|Read-only inventory| AWS
```

### Network layout

| Component | CIDR / configuration | Purpose |
|---|---|---|
| VPC | 10.20.0.0/16 | Isolated network |
| Public subnet A | 10.20.1.0/24 | Demo EC2 |
| Public subnet B | 10.20.2.0/24 | Second-AZ public network |
| Private subnet A | 10.20.11.0/24 | Private workload space |
| Private subnet B | 10.20.12.0/24 | Private workload space |
| Public default route | 0.0.0.0/0 to Internet Gateway | Public subnet internet route |
| Private default route | None in baseline | No internet egress; avoids NAT charges |

```mermaid
flowchart TB
  Internet((Internet)) --> IGW[Internet Gateway]
  subgraph VPC["VPC 10.20.0.0/16"]
    subgraph AZA["Availability Zone A"]
      PubA["Public subnet 10.20.1.0/24"]
      PrivA["Private subnet 10.20.11.0/24"]
    end
    subgraph AZB["Availability Zone B"]
      PubB["Public subnet 10.20.2.0/24"]
      PrivB["Private subnet 10.20.12.0/24"]
    end
    RTB["Public route table: 0.0.0.0/0 → IGW"]
    EC2["EC2 demo instance + Nginx"]
    SGA["Security group: SSH from admin /32; HTTP demo"]
    PubA --> EC2
    EC2 --- SGA
    PubA --- RTB
    PubB --- RTB
  end
  IGW --> RTB
  PrivA -. "local VPC route only" .- VPC
  PrivB -. "local VPC route only" .- VPC
```

The diagram is conceptual: route table associations and the VPC-local route are simplified for readability. The Terraform resources are the source of truth.

## 3. Repository structure

```text
projects/aws-infrastructure-automation/
├── README.md
├── terraform/
│   ├── versions.tf
│   ├── variables.tf
│   ├── main.tf
│   └── outputs.tf
├── python/
│   ├── ec2_inventory.py
│   └── requirements.txt
├── jenkins/
│   └── Jenkinsfile
└── docs/
    ├── architecture.md
    ├── troubleshooting.md
    └── evidence/
```

## 4. Prerequisites and account safety

- A dedicated AWS learning account with MFA enabled.
- An AWS budget alert before provisioning.
- AWS CLI v2, Terraform 1.6+, Git and Python 3.
- An EC2 key pair already created in the chosen region.
- An IAM identity with only the permissions needed for this lab.
- Your current public IPv4 address in CIDR notation, ending in `/32`.

Verify the tools:

```bash
aws --version
terraform version
git --version
python3 --version
```

Authenticate using AWS IAM Identity Center or another approved short-lived credential flow where possible. For a simple local lab, configure the CLI securely and verify the active identity:

```bash
aws sts get-caller-identity
aws configure list
```

Never commit access keys, secret keys, session tokens, private keys, real inventory files or state files. Do not paste secrets into Jenkins logs.

## 5. Step-by-step implementation

### Step 1 — Clone the repository

```bash
git clone https://github.com/krishnakumarg357/DevOps.git
cd DevOps/projects/aws-infrastructure-automation
```

### Step 2 — Configure Terraform variables

Copy the example file and edit it locally (the real file is excluded from Git):

```bash
cp terraform/terraform.tfvars.example terraform/terraform.tfvars
```

Then edit `terraform/terraform.tfvars`:

```hcl
aws_region   = "ap-south-1"
key_name     = "YOUR_EXISTING_EC2_KEYPAIR"
admin_cidr   = "YOUR_PUBLIC_IPV4/32"
instance_type = "t3.micro"
```

This file is intentionally excluded from Git. Confirm the key pair exists in the selected region and that the CIDR is your current public IP, not a guessed address.

### Step 3 — Read the Terraform configuration

- `versions.tf`: pins the Terraform/provider compatibility range and configures the AWS provider.
- `variables.tf`: declares region, key pair, admin CIDR and instance type.
- `main.tf`: creates the VPC, subnets, gateways, routes, security group, IAM role/profile, EC2 and S3 bucket.
- `outputs.tf`: exposes resource identifiers and the demo instance public IP.

Before applying, explain what each resource does and how Terraform infers dependency order from resource references.

### Step 4 — Initialize, format and validate

```bash
cd terraform
terraform init
terraform fmt -recursive
terraform validate
```

Expected result: initialization completes, formatting makes no further changes, and validation reports a valid configuration.

### Step 5 — Review the plan before creating resources

```bash
terraform plan -out=tfplan
terraform show tfplan
```

Check the proposed region, instance type, subnet placement, ingress CIDRs, IAM policy and S3 settings. Do not apply a plan you do not understand.

```bash
terraform apply tfplan
```

### Step 6 — Verify networking and resources

```bash
terraform output
aws ec2 describe-vpcs --filters Name=tag:Project,Values=aws-iac-lab
aws ec2 describe-subnets --filters Name=tag:Project,Values=aws-iac-lab
aws ec2 describe-route-tables --filters Name=vpc-id,Values=YOUR_VPC_ID
aws ec2 describe-instances --filters Name=tag:Project,Values=aws-iac-lab
```

Verify in the AWS Console:
1. VPC and four subnets exist in two AZs.
2. Public route table has a default route to the Internet Gateway.
3. Private route tables have no internet default route in this baseline.
4. EC2 is in the first public subnet.
5. SSH ingress is restricted to your administrator /32.
6. S3 blocks public access, has encryption and versioning enabled.
7. EC2 has an attached IAM instance profile.

### Step 7 — Test the web server and SSH

```bash
curl http://$(terraform output -raw ec2_public_ip)
ssh -i /path/to/key.pem ubuntu@$(terraform output -raw ec2_public_ip)
```

Use the AMI's correct default username. If SSH fails, check the key pair, file permissions, route table, public IP, security group CIDR and your local network. Never solve this by opening SSH to the entire internet.

### Step 8 — Run the Boto3 inventory tool

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r python/requirements.txt
python python/ec2_inventory.py
```

The script uses the AWS credential chain and read-only EC2 describe calls. Extend it as exercises:
- Add region selection from an environment variable.
- Export inventory to JSON and CSV.
- List EBS volumes and flag unattached volumes for human review.
- Report S3 bucket name, region, versioning and public-access-block settings.
- Add structured logging and error handling.

Do not automatically delete resources based solely on an "unused" report.

### Step 9 — Understand Terraform state

Terraform state maps configuration to real resources. It can contain sensitive values, so protect it.

For a first disposable lab, local state is acceptable. For team use, bootstrap a separate S3 state bucket with versioning, encryption and public access blocked. Configure supported state locking for the Terraform version in use, then migrate state deliberately. Do not try to create the backend bucket from the same root module that depends on it as its backend.

### Step 10 — Add Jenkins validation and controlled deployment

Pipeline flow:

```mermaid
flowchart TD
  Push[Git push or pull request] --> Checkout[Checkout source]
  Checkout --> Fmt[terraform fmt -check]
  Fmt --> Init[terraform init]
  Init --> Validate[terraform validate]
  Validate --> Plan[terraform plan]
  Plan --> Review[Human reviews plan]
  Review -->|Reject| Stop[Stop without applying]
  Review -->|Approve protected main branch| Apply[terraform apply]
  Apply --> Verify[Verify outputs and AWS resources]
```

Use a dedicated Jenkins agent with Terraform and AWS CLI. Bind credentials securely and use short-lived role credentials where possible. Keep apply behind branch protection and a human approval. Review the sample Jenkinsfile and adapt credential/role configuration to your Jenkins environment before running it.

## 6. Security review checklist

- [ ] MFA enabled on the AWS identity.
- [ ] No credentials committed to Git.
- [ ] SSH limited to a single administrator /32.
- [ ] IAM policy grants only required actions and resources.
- [ ] S3 public access blocked and encryption enabled.
- [ ] Terraform state stored securely.
- [ ] Jenkins credentials stored in the credential store.
- [ ] Terraform plan reviewed before apply.
- [ ] Logs and screenshots sanitized before publishing.

## 7. Cost and cleanup

This baseline intentionally avoids a NAT Gateway. EC2, EBS storage, public IPv4 addresses and S3 usage can still incur charges. Check current AWS pricing and your billing dashboard.

When finished:

```bash
terraform plan -destroy
terraform destroy
```

Verify that EC2 instances, EBS volumes, public IP allocations and any optional NAT Gateways/load balancers are removed. If you retain the S3 bucket, understand that it is a billable resource and may intentionally remain.

## 8. Troubleshooting labs

| Failure | Investigation |
|---|---|
| `InvalidKeyPair.NotFound` | Confirm key pair name and region. |
| SSH timeout | Check instance status, public IP, IGW route, subnet association and SSH /32 rule. |
| HTTP timeout | Check Nginx service, EC2 status checks and TCP/80 ingress. |
| `AccessDenied` | Identify the denied API action and correct least-privilege policy. |
| Terraform drift | Read the plan and determine whether the change was intentional. |
| S3 access denied | Check identity policy, bucket policy, public-access block and encryption permissions. |
| State lock or stale state | Identify the active operation; never force-unlock without confirming no operation is running. |

See [troubleshooting guide](docs/troubleshooting.md) and [architecture notes](docs/architecture.md).

## 9. Interview questions

1. What is Infrastructure as Code and why use Terraform?
2. What makes a subnet public or private?
3. How do route tables, Internet Gateways and NAT Gateways differ?
4. Why attach an IAM role to EC2 instead of storing access keys?
5. What is Terraform state and why must it be protected?
6. What is the difference between `terraform plan` and `terraform apply`?
7. How would you detect and manage configuration drift?
8. How would you safely identify unattached EBS volumes?
9. How would you prevent unreviewed infrastructure changes through Jenkins?
10. What AWS resources can continue costing money after a lab?

## 10. Portfolio evidence to capture

Create `docs/evidence/` and add your own screenshots after successfully completing the lab:
- Terraform plan summary with account identifiers redacted.
- VPC and subnet view.
- Route table associations.
- EC2 instance and security group.
- S3 bucket security settings.
- Boto3 inventory output.
- Jenkins successful validation/approval run.

Do not use fabricated screenshots or claim successful deployment before you have run it yourself.
