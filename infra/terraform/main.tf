# MAISON ÉCLAT — AWS infrastructure.
#
# Deliberately small: one EC2 host running one container, pulling images from
# ECR. No load balancer and no ECS, because both cost real money every hour and
# neither earns its keep for a single-container project.
#
# NOTE ON SECRETS: no Razorpay or Supabase key appears anywhere in this config.
# Terraform state stores every value it manages in PLAINTEXT, so putting them
# here would write your service-role key to a file on disk. They are placed on
# the instance out-of-band instead — see /opt/eclat/.env in the docs.

# ── Networking: the account's default VPC ─────────────────────────────────
# Reusing the default VPC rather than building one keeps this readable and
# avoids NAT gateway charges (~$32/month) that a private-subnet design implies.
data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
}

# ── AMI ───────────────────────────────────────────────────────────────────
# Amazon Linux 2023, resolved at plan time so we always launch a patched image.
data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-kernel-6.1-x86_64"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

# ── ECR: the image registry Jenkins pushes to ─────────────────────────────
resource "aws_ecr_repository" "app" {
  name                 = var.project
  image_tag_mutability = "MUTABLE" # the `latest` tag gets reassigned each deploy

  image_scanning_configuration {
    scan_on_push = true
  }

  # Lets `terraform destroy` remove the repository even with images in it.
  # Fine for a project; you would not want this on a production registry.
  force_delete = true
}

resource "aws_ecr_lifecycle_policy" "app" {
  repository = aws_ecr_repository.app.name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Expire all but the newest ${var.ecr_keep_last_n_images} images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = var.ecr_keep_last_n_images
      }
      action = { type = "expire" }
    }]
  })
}

# ── IAM: let the instance pull from ECR without stored credentials ────────
# The instance assumes a role and receives short-lived, auto-rotating creds
# from the metadata service. No AWS access key ever lands on the box.
resource "aws_iam_role" "instance" {
  name = "${var.project}-instance"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ec2.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "ecr_pull" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"
}

# Session Manager: a browser shell into the box without opening port 22 at all.
# Useful the day your home IP changes and locks you out of your own server.
resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "instance" {
  name = "${var.project}-instance"
  role = aws_iam_role.instance.name
}

# ── Security group ────────────────────────────────────────────────────────
resource "aws_security_group" "app" {
  name        = "${var.project}-app"
  description = "HTTP from anywhere; SSH from one address only"
  vpc_id      = data.aws_vpc.default.id
}

resource "aws_vpc_security_group_ingress_rule" "http" {
  security_group_id = aws_security_group.app.id
  description       = "Public HTTP — the storefront itself"
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 80
  to_port           = 80
  ip_protocol       = "tcp"
}

resource "aws_vpc_security_group_ingress_rule" "ssh" {
  security_group_id = aws_security_group.app.id
  description       = "SSH — restricted to the operator's address"
  cidr_ipv4         = var.allowed_ssh_cidr
  from_port         = 22
  to_port           = 22
  ip_protocol       = "tcp"
}

# Note there is no rule for var.app_port: the container is published to host
# port 80, so 3000 is never exposed to the internet.

resource "aws_vpc_security_group_egress_rule" "all" {
  security_group_id = aws_security_group.app.id
  description       = "Outbound — ECR, Razorpay, Supabase, package mirrors"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

# ── The instance ──────────────────────────────────────────────────────────
resource "aws_key_pair" "deploy" {
  key_name   = "${var.project}-deploy"
  public_key = file(pathexpand(var.ssh_public_key_path))
}

resource "aws_instance" "app" {
  ami                    = data.aws_ami.al2023.id
  instance_type          = var.instance_type
  subnet_id              = data.aws_subnets.default.ids[0]
  vpc_security_group_ids = [aws_security_group.app.id]
  iam_instance_profile   = aws_iam_instance_profile.instance.name
  key_name               = aws_key_pair.deploy.key_name

  user_data = templatefile("${path.module}/user_data.sh", {
    aws_region = var.aws_region
    app_port   = var.app_port
  })

  # Replaces the instance when the bootstrap script changes, rather than
  # leaving a running box configured by an older version of it.
  user_data_replace_on_change = true

  root_block_device {
    volume_size           = 20 # GB — free tier allows 30
    volume_type           = "gp3"
    encrypted             = true
    delete_on_termination = true
  }

  metadata_options {
    # IMDSv2 only. IMDSv1 lets any SSRF bug in the app read the instance's
    # IAM credentials; requiring a token closes that off.
    http_tokens   = "required"
    http_endpoint = "enabled"
  }

  tags = { Name = "${var.project}-app" }
}

resource "aws_eip" "app" {
  count    = var.create_eip ? 1 : 0
  instance = aws_instance.app.id
  domain   = "vpc"
  tags     = { Name = "${var.project}-app" }
}
