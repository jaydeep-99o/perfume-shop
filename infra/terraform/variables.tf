variable "aws_region" {
  description = "AWS region to deploy into. ap-south-1 (Mumbai) keeps latency low for an INR/Razorpay storefront."
  type        = string
  default     = "ap-south-1"
}

variable "project" {
  description = "Name prefix for every resource. Change it to run a second, isolated copy."
  type        = string
  default     = "eclat"
}

variable "instance_type" {
  description = <<-EOT
    EC2 instance size.

    CHECK FREE-TIER ELIGIBILITY FOR YOUR REGION AND ACCOUNT before applying.
    AWS's classic free tier covers t2.micro in some regions and t3.micro in
    others, and only for the account's first 12 months — newer accounts are on
    a credit model instead. Getting this wrong is the difference between free
    and roughly $8/month.
  EOT
  type        = string
  default     = "t3.micro"
}

variable "allowed_ssh_cidr" {
  description = <<-EOT
    CIDR permitted to reach port 22 — set this to YOUR public address as a /32,
    e.g. "203.0.113.4/32" (find it with `curl ifconfig.me`).

    Deliberately has no default. Opening SSH to 0.0.0.0/0 gets a box on the
    public internet credential-stuffed within hours, and a default here would
    make that the path of least resistance.
  EOT
  type        = string

  validation {
    condition     = can(cidrhost(var.allowed_ssh_cidr, 0))
    error_message = "allowed_ssh_cidr must be valid CIDR notation, e.g. 203.0.113.4/32."
  }
}

variable "ssh_public_key_path" {
  description = "Path to the PUBLIC half of your SSH key. Generate one with `ssh-keygen -t ed25519`. Never point this at the private key."
  type        = string
  default     = "~/.ssh/id_ed25519.pub"
}

variable "app_port" {
  description = "Port the container listens on inside the host. Published to host port 80."
  type        = number
  default     = 3000
}

variable "create_eip" {
  description = <<-EOT
    Attach a static Elastic IP.

    Without one the instance's public IP changes every stop/start, which breaks
    the Jenkins deploy target. With one the address is stable. Either way AWS
    bills for a public IPv4 address (~$3.60/month) unless the free tier's 750
    monthly hours still cover your account.
  EOT
  type        = bool
  default     = false
}

variable "ecr_keep_last_n_images" {
  description = "How many images to retain in ECR. Older ones are expired automatically so storage doesn't creep past the 500 MB free allowance."
  type        = number
  default     = 10
}

variable "budget_alert_email" {
  description = <<-EOT
    Email to warn when spending approaches the monthly limit. Leave empty to
    create no budget at all.

    Strongly recommended. Nothing else in this configuration will tell you that
    the free tier lapsed; the instance simply keeps running and billing.
  EOT
  type        = string
  default     = ""
}

variable "monthly_budget_usd" {
  description = <<-EOT
    Monthly spend limit, in USD, that triggers the alerts.

    The default is deliberately low. Inside the free tier this stack should cost
    about $0, so anything approaching $5 means an assumption broke — and that is
    exactly when you want to hear about it.
  EOT
  type        = number
  default     = 5
}

