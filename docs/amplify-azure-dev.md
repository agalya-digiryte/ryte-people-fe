# Azure Repos dev to Amplify Hosting

Pushes to Azure Repos `ryte-people-fe` branch `dev` run `azure-pipelines.yml`.
Azure installs the lockfile, checks TypeScript, tests deployment handling, builds
a static Next.js site at the domain root, saves that artifact, and deploys it
to Amplify's `dev` branch. Other branches and pull requests never publish.
Vercel and GitHub configuration is unchanged.

## One-time AWS setup (existing stacks)

Account: `315208930291`. Region: Mumbai, `ap-south-1`.
There is no Ryte People Amplify app yet; these resources create a dedicated one.
No new CloudFormation stack is required.

1. Using an administrator, update the existing
   `dev-ryte-people-backend-pipeline-permissions` stack with the updated IaC
   `stacks/backend-pipeline-permissions.yaml`. This adds the
   `RytePeopleDevFrontendHosting` managed policy alongside the existing policy
   (separate policies keep within the IAM policy size limit).
2. Update `dev-ryte-people-common-resources-stack` using the updated IaC
   `stacks/common-resources.yaml`. Keep all current parameter values.
   This adds only a dev Amplify WEB app and dev branch, with no linked Git provider,
   Lambda role, or new backend. Use CloudFormation's existing-stack Update option.
3. Copy `FrontendAmplifyOrigin` from that stack's Outputs; it will look like
   `https://dev.<app-id>.amplifyapp.com`. `FrontendAmplifyAppId` is discovered
   automatically by the frontend deployment script.
4. In the existing Cognito app client `7nk2rga5r4n56tvpp225gotc7a`, add that
   origin to BOTH allowed callback URLs and allowed sign-out URLs, preserving
   the existing localhost/Vercel URLs. The app currently redirects to its
   origin without a trailing slash. Do not replace the user pool, client,
   Google provider, users, or onboarding flow.
5. Update the existing common-resources stack's `FrontendOrigin` parameter to
   the Amplify origin so document uploads allow that origin. This updates the
   existing S3 bucket CORS; localhost remains allowed in dev.
6. In the backend pipeline, change the dev `FRONTEND_ORIGIN` value to the
   Amplify origin and redeploy the existing backend stack. This sets backend
   CORS and links in invitation/notification emails. The backend currently
   supports one hosted frontend origin plus localhost; after this switch,
   Vercel is no longer the supported origin for that backend. This is a
   hosting-origin change, not a change to the email or approval workflow.
7. Persist the same `FRONTEND_ORIGIN` value in the IaC dev pipeline before its
   next Cognito/common-resource deployment. The Cognito deployment helper
   verifies the callback already exists. Keep `FRONTEND_BASE_PATH` empty.

## One-time Azure setup

1. Ensure the AWS Toolkit extension and existing AWS service connection
   `Ryte-People` are available to the frontend pipeline.
2. Create a pipeline in Azure DevOps > Pipelines > New pipeline > Azure Repos Git
   > `ryte-people-fe` > Existing Azure Pipelines YAML file.
3. Select branch `dev`, file `/azure-pipelines.yml`, and save the pipeline.
   Authorize its use of the `Ryte-People` service connection.
4. Commit/push the frontend configuration to Azure `dev`. Only committed
   changes are deployed. No push or cloud deployment was performed while
   preparing these files.

The YAML contains public dev API/Cognito identifiers matching current stack
outputs. Override them with pipeline variables when changing environments.
AWS credentials are supplied by the service connection, never frontend code.
The pipeline does not alter Cognito configuration or backend stacks.

## Deployment checks

The deploy step confirms the account, dedicated static app and branch,
Cognito callbacks/sign-out URLs, and backend origin before uploading.
It fails with a setup message instead of publishing a known broken login.
A successful job means Amplify returned `SUCCEED`, not just that an upload
was accepted. Check the new URL's sign-in, request pages, direct `/login/`
load, and document uploads after the first deployment.

## Local checks

```powershell
python -m unittest discover -s scripts/tests -p "test_*.py"
$env:AMPLIFY_STATIC_EXPORT = "true"
$env:NEXT_PUBLIC_GITHUB_PAGES = "false"
npm run build
```

`AMPLIFY_STATIC_EXPORT` affects only builds where it is explicitly true.
The GitHub Pages base path remains restricted to its existing flag; Amplify
serves from `/`. Do not commit `out/`, credentials, or `.env.local`.

AWS references:
- https://docs.aws.amazon.com/amplify/hosting/userguide/manual-deploys.html
- https://docs.aws.amazon.com/cli/latest/reference/amplify/create-deployment.html
- https://docs.aws.amazon.com/cli/latest/reference/amplify/start-deployment.html
