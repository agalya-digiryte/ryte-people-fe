# Digiryte People - Phase 1 backend plan

The current AWS architecture and workflow diagrams are in `output/pdf/ryte-people-aws-architecture-and-workflows.pdf`.

## Design summary

- Modular serverless monolith: one FastAPI/Mangum codebase and SAM release, split into domain Lambda functions.
- Follow the supplied backend's API Gateway/Cognito, shared Python layer, and SAM/CloudFormation pattern; use the AWS service connection already configured for this repository in Azure DevOps (`AWSShellScript@1`). Exclude unrelated survey and RDS/Valkey components.
- React.js is the web client. The Azure DevOps connection name and underlying credential method are taken from the existing repository configuration, not inferred from the separate Finovo example.
- Google sign-in through Cognito; backend resolves the authenticated subject to an employee and enforces role/resource scope.
- Phase 1 estimate: 7 API Lambdas, 6 DynamoDB tables, 7 GSIs, about 40 API operations.
- Automated attendance generation, notification inbox, reminders, and announcements are Phase 2; their UI/routes and AWS resources are disabled and excluded from the MVP deployment.

The diagram PDF shows AWS architecture, Phase 1 workflows, Lambda/API and DynamoDB mapping, the Azure DevOps deployment flow using the existing AWS service connection, and a separate disabled Phase 2 architecture. Phase 2 adds three Lambdas (Engagement API, NotificationWorker, AttendanceJob), one Engagement table with one proposed GSI, EventBridge schedules, notification SQS/DLQ, and a Scheduler DLQ; SES is optional for email delivery.
