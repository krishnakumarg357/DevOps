"""Read-only EC2 inventory report using the standard AWS credential chain."""

import json
import boto3
from botocore.exceptions import BotoCoreError, ClientError


def main() -> None:
    session = boto3.Session()
    ec2 = session.client("ec2")
    paginator = ec2.get_paginator("describe_instances")

    instances = []
    for page in paginator.paginate():
        for reservation in page.get("Reservations", []):
            for instance in reservation.get("Instances", []):
                tags = {tag["Key"]: tag["Value"] for tag in instance.get("Tags", [])}
                instances.append({
                    "instance_id": instance["InstanceId"],
                    "name": tags.get("Name", ""),
                    "state": instance["State"]["Name"],
                    "instance_type": instance["InstanceType"],
                    "private_ip": instance.get("PrivateIpAddress"),
                    "public_ip": instance.get("PublicIpAddress"),
                    "availability_zone": instance["Placement"]["AvailabilityZone"],
                })

    print(json.dumps(instances, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (BotoCoreError, ClientError) as exc:
        raise SystemExit(f"AWS API request failed: {exc}") from exc
