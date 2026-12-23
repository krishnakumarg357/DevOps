# Project 01 — AWS Infrastructure Provisioning & Automation

## Objective

Provision a small AWS network and compute environment with Terraform, inspect resources with Python/Boto3, and run infrastructure validation through Jenkins.

## Architecture and scope

- One custom VPC: `10.20.0.0/16`
- Two public subnets in separate Availability Zones
- Two private subnets in separate Availability Zones
- Internet Gateway and public route table
- Private route tables (no NAT by default, to avoid recurring NAT charges)
- A small EC2 instance in a public subnet for the initial connectivity exercise
- Security group restricted to your own public IP for SSH
- EC2 IAM role with a minimal S3 read policy
- Private S3 bucket with encryption and versioning

**Important design choice:** private subnets are created but have no internet egress by default. Add a NAT Gateway only as a deliberate later exercise; it has ongoing hourly and data-processing charges. For a production design, consider multi-AZ egress, endpoints, centralized egress and workload placement.

## Prerequisites

- An AWS account dedicated to learning, with MFA and a budget alert
- AWS CLI v2, Terraform, Git and Python 3
- An IAM identity with only the permissions needed for this lab
- An SSH key pair created in your target AWS region
- A Linux terminal

Verify tools:

```bash
aws --version
terraform version
git --version
python3 --version
```

Configure credentials using an approved method (prefer AWS IAM Identity Center or short-lived role credentials):

```bash
aws configure
aws sts get-caller-identity
```

Do not put credentials in source files or commit `~/.aws/` files.

## Repository layout

```text
projects/aws-infrastructure-automation/
├── README.md
├── terraform/
│   ├── versions.tf
│   ├── variables.tf
│   ├── main.tf
│   └── outputs.tf
├── python/
│   └── ec2_inventory.py
├── jenkins/
│   └── Jenkinsfile
└── docs/
    ├── architecture.md
    └── troubleshooting.md
```

## Step 1 — Clone and prepare

```bash
git clone https://github.com/krishnakumarg357/DevOps.git
cd DevOps/projects/aws-infrastructure-automation
mkdir -p terraform python jenkins docs
```

Copy the Terraform examples in this repository into the `terraform/` directory. Set your region, SSH key name and your public IP CIDR in `terraform.tfvars` (do not commit that file if it contains personal values).

Example `terraform.tfvars`:

```hcl
aws_region       = "ap-south-1"
key_name         = "your-existing-ec2-keypair"
admin_cidr       = "YOUR_PUBLIC_IP/32"
```

## Step 2 — Understand and provision the network

Review `terraform/main.tf`. Understand the VPC, subnet CIDRs, Availability Zones, Internet Gateway, route tables and subnet associations before applying.

```bash
cd terraform
terraform init
terraform fmt -recursive
terraform validate
terraform plan -out=tfplan
terraform show tfplan
```

Only after reviewing the plan:

```bash
terraform apply tfplan
```

## Step 3 — Verify AWS resources

```bash
aws ec2 describe-vpcs --filters Name=tag:Project,Values=aws-iac-lab
aws ec2 describe-subnets --filters Name=tag:Project,Values=aws-iac-lab
aws ec2 describe-instances --filters Name=tag:Project,Values=aws-iac-lab
aws s3api list-buckets
```

Check the AWS console too. Confirm that SSH ingress is restricted to your IP, S3 public access is blocked, and the EC2 instance has an IAM role rather than static access keys.

## Step 4 — Test EC2 access

Use the public IP output by Terraform:

```bash
ssh -i /path/to/your-key.pem ubuntu@PUBLIC_IP
```

Use the correct username for your AMI. Never open SSH to `0.0.0.0/0`. If your ISP changes your IP, update the variable and apply a reviewed plan.

## Step 5 — Automate inventory with Boto3

Install the SDK:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install boto3
python python/ec2_inventory.py
```

The script uses the AWS credential chain and read-only EC2 API calls. Extend it to export CSV/JSON, list S3 bucket settings, and identify unattached EBS volumes. Treat "unused" detection as a review report, not automatic deletion.

## Step 6 — Add Jenkins CI

Install Jenkins with Terraform and AWS CLI available on the agent, or use a dedicated agent image. Configure AWS access with a short-lived role or secure Jenkins credential binding.

Create a pipeline that runs `terraform fmt -check`, `terraform init`, `terraform validate` and `terraform plan`. Require a human approval before `terraform apply`. Do not run apply automatically on every pull request.

The sample Jenkinsfile is in `jenkins/Jenkinsfile`. Adapt the credential binding to your Jenkins installation.

## Step 7 — Remote state (separate bootstrap)

Start with local state for the first lab run. For team workflows, create a separate state bucket in a bootstrap stack, enable versioning and encryption, block public access, and configure state locking using a supported Terraform locking approach for your Terraform version. Only then configure the backend and migrate state with `terraform init -migrate-state`.

Do not create the backend bucket from the same root module that uses it as its backend.

## Step 8 — Destroy and cost-check

When the exercise is complete:

```bash
terraform plan -destroy
terraform destroy
```

Confirm in the AWS console that EC2, EBS, Elastic IPs, NAT Gateways (if added), load balancers and other billable resources are removed. Keep S3 state buckets only if you intentionally need them.

## Troubleshooting exercises

1. **InvalidKeyPair.NotFound** — check the key pair exists in the selected region.
2. **SSH timeout** — inspect public IP, route table, Internet Gateway, security group CIDR and local network.
3. **AccessDenied** — identify the denied API action and correct the IAM policy with least privilege.
4. **Terraform state drift** — inspect `terraform plan`; do not manually edit state as a first response.
5. **Resource already exists** — determine ownership and consider import rather than creating duplicates.
6. **S3 access denied** — check identity policy, bucket policy, encryption/KMS permissions and public access block.

## Interview discussion

- Why use Terraform instead of manual console provisioning?
- What is the difference between a public and private subnet?
- How do route tables and an Internet Gateway work?
- Why should EC2 use an IAM role instead of access keys?
- What is Terraform state, and why protect it?
- How would you prevent accidental destructive changes in Jenkins?
- How would you identify unattached EBS volumes safely?

## Evidence to add

Save your own sanitized screenshots and outputs under `docs/evidence/`: Terraform plan summary, VPC/subnet view, EC2 details, Boto3 report and Jenkins run. Never include credentials, private IP details you consider sensitive, account identifiers or key material.
