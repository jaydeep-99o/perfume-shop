# Cost guardrail.
#
# A t3.micro that quietly falls out of the free tier costs about $8/month, and
# the first you would hear of it is a card statement. This budget emails you
# instead — at 80% of the limit, at 100%, and as soon as the *forecast* says
# you are heading past it, which usually lands days before the money does.
#
# AWS Budgets is free for the first two budgets, so this costs nothing.
#
# Skipped entirely when budget_alert_email is empty. An alarm with nowhere to
# send its alert is decoration, so we would rather create nothing and let the
# omission be visible in the plan.

resource "aws_budgets_budget" "monthly" {
  count = var.budget_alert_email == "" ? 0 : 1

  name         = "${var.project}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Actual spend crossing 80% — early warning, still cheap to react to.
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }

  # Actual spend reaching the limit.
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }

  # Forecast to exceed the limit. This is the one that actually saves money:
  # it fires on the trend, before the spend has happened.
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.budget_alert_email]
  }
}
