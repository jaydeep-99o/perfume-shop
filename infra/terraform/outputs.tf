locals {
  public_ip = var.create_eip ? aws_eip.app[0].public_ip : aws_instance.app.public_ip
}

output "ecr_repository_url" {
  description = "Image registry. Set this as ECR_REPO in the Jenkins pipeline."
  value       = aws_ecr_repository.app.repository_url
}

output "instance_id" {
  description = "EC2 instance id — use with `aws ssm start-session` if SSH is unreachable."
  value       = aws_instance.app.id
}

output "public_ip" {
  description = "Public address of the host. NOTE: without create_eip this changes on every stop/start."
  value       = local.public_ip
}

output "app_url" {
  description = "The storefront."
  value       = "http://${local.public_ip}"
}

output "ssh_command" {
  description = "Shell into the host."
  value       = "ssh ec2-user@${local.public_ip}"
}

output "deploy_command" {
  description = "What the Jenkins deploy stage runs, for manual use."
  value       = "ssh ec2-user@${local.public_ip} '/opt/eclat/deploy.sh ${aws_ecr_repository.app.repository_url}:latest'"
}

output "env_upload_command" {
  description = "One-time: place runtime secrets on the host. Terraform never sees them."
  value       = "ssh ec2-user@${local.public_ip} 'sudo tee /opt/eclat/.env > /dev/null && sudo chmod 600 /opt/eclat/.env' < .env.production"
}
