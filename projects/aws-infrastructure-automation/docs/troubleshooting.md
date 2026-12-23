# AWS lab troubleshooting

| Symptom | Checks |
|---|---|
| Terraform cannot authenticate | Run aws sts get-caller-identity; inspect credential source and region |
| Key pair not found | Confirm key pair name and AWS region |
| SSH timeout | Check public IP, subnet route table, Internet Gateway, security group /32 and local network |
| HTTP does not respond | Check EC2 status checks, user-data/cloud-init logs, Nginx service and security group |
| AccessDenied | Identify the denied API action; grant only the required least-privilege permission |
| Terraform drift | Review plan and resource ownership; import existing resources when appropriate |
| S3 access denied | Inspect identity policy, bucket policy, encryption and KMS permissions |

Useful commands:

```bash
aws sts get-caller-identity
aws ec2 describe-instance-status --include-all-instances
terraform state list
terraform plan
sudo cloud-init status --long
sudo journalctl -u nginx --no-pager
sudo systemctl status nginx
```

Never paste credentials, secret values, private keys or unredacted account details into issue reports.
