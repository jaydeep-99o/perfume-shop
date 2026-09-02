terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # State is local by default, which is fine for one person on one machine.
  # For a team, uncomment and point at an S3 bucket + DynamoDB lock table —
  # local state can't be shared and has no locking, so two applies race.
  #
  # backend "s3" {
  #   bucket       = "your-tf-state-bucket"
  #   key          = "eclat/terraform.tfstate"
  #   region       = "ap-south-1"
  #   use_lockfile = true
  # }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project   = var.project
      ManagedBy = "terraform"
    }
  }
}
