output "ecr_repository_url" { value = aws_ecr_repository.app.repository_url }
output "alb_url"            { value = "http://${aws_lb.app.dns_name}" }
output "ecs_cluster"        { value = aws_ecs_cluster.main.name }
output "ecs_service"        { value = aws_ecs_service.app.name }
output "aws_account_id"     { value = data.aws_caller_identity.me.account_id }
