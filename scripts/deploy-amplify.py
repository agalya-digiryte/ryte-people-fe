"""Publish Azure's validated static artifact to the existing Amplify dev branch."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
import urllib.request
import zipfile


def aws(*args):
    result = subprocess.run(
        ["aws", *args, "--region", os.getenv("AWS_REGION", "ap-south-1"), "--output", "json", "--no-cli-pager"],
        capture_output=True, text=True, check=False, timeout=90,
    )
    if result.returncode:
        # Never print presigned upload URLs or raw CLI request bodies.
        raise RuntimeError(f"AWS {args[0]} {args[1]} failed. Check the service connection IAM permissions and AWS resource setup.")
    return json.loads(result.stdout)


def stack(name):
    return aws("cloudformation", "describe-stacks", "--stack-name", name)["Stacks"][0]


def package_site(directory, destination):
    directory = Path(directory).resolve()
    for entry in ("index.html", "login/index.html", "404.html"):
        if not (directory / entry).is_file():
            raise RuntimeError(f"Missing static artifact: {entry}. Build with AMPLIFY_STATIC_EXPORT=true.")
    files = sorted(path for path in directory.rglob("*") if path.is_file())
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as bundle:
        for path in files:
            if path.is_symlink() or not path.resolve().is_relative_to(directory):
                raise RuntimeError("Artifact contains a symbolic link or external file.")
            bundle.write(path, path.relative_to(directory).as_posix())


def wait_for_job(app_id, branch, job_id, timeout=600):
    deadline = time.monotonic() + timeout
    previous = None
    while time.monotonic() < deadline:
        status = aws("amplify", "get-job", "--app-id", app_id, "--branch-name", branch, "--job-id", job_id)["job"]["summary"]["status"]
        if status != previous:
            print(f"Amplify deployment {job_id}: {status}", flush=True)
            previous = status
        if status == "SUCCEED":
            return
        if status in {"FAILED", "CANCELLED"}:
            raise RuntimeError(f"Amplify deployment {job_id} ended with {status}.")
        time.sleep(5)
    raise RuntimeError(f"Timed out waiting for Amplify job {job_id}; inspect that job before rerunning.")


def main():
    branch = os.environ.get("AMPLIFY_BRANCH", "dev")
    if branch != "dev":
        raise RuntimeError("This pipeline deploys only the dev branch.")
    expected = os.environ.get("EXPECTED_AWS_ACCOUNT_ID", "")
    if not re.fullmatch(r"\d{12}", expected):
        raise RuntimeError("EXPECTED_AWS_ACCOUNT_ID must be configured.")
    if aws("sts", "get-caller-identity")["Account"] != expected:
        raise RuntimeError("Refusing deployment to an unexpected AWS account.")

    outputs = {item["OutputKey"]: item["OutputValue"] for item in stack("dev-ryte-people-common-resources-stack").get("Outputs", [])}
    app_id = outputs.get("FrontendAmplifyAppId", "")
    if not re.fullmatch(r"d[a-z0-9]+", app_id):
        raise RuntimeError("Deploy the Amplify additions to the existing common-resources stack first.")
    app = aws("amplify", "get-app", "--app-id", app_id)["app"]
    if app["platform"] != "WEB" or app.get("repository"):
        raise RuntimeError("Expected a static WEB Amplify app with deployment managed by Azure.")
    aws("amplify", "get-branch", "--app-id", app_id, "--branch-name", branch)
    origin = f"https://{branch}.{app['defaultDomain']}"

    client = aws("cognito-idp", "describe-user-pool-client",
                 "--user-pool-id", os.environ["NEXT_PUBLIC_COGNITO_USER_POOL_ID"],
                 "--client-id", os.environ["NEXT_PUBLIC_COGNITO_CLIENT_ID"])["UserPoolClient"]
    for key in ("CallbackURLs", "LogoutURLs"):
        if origin not in {url.rstrip("/") for url in client.get(key, [])}:
            raise RuntimeError(f"Add {origin} to the existing Cognito app client's {key}, preserving existing URLs.")
    parameters = {p["ParameterKey"]: p.get("ParameterValue", "") for p in stack("dev-ryte-people-backend").get("Parameters", [])}
    if origin not in parameters.get("CorsAllowOrigin", "").split(","):
        raise RuntimeError(f"Configure the existing backend CorsAllowOrigin / FRONTEND_ORIGIN as {origin} before deploying this website.")

    with tempfile.TemporaryDirectory() as temporary:
        archive = Path(temporary) / "site.zip"
        package_site(os.environ["AMPLIFY_ARTIFACT_DIR"], archive)
        deployment = aws("amplify", "create-deployment", "--app-id", app_id, "--branch-name", branch)
        request = urllib.request.Request(deployment["zipUploadUrl"], data=archive.read_bytes(), method="PUT", headers={"Content-Type": "application/zip"})
        try:
            with urllib.request.urlopen(request, timeout=180):
                pass
        except Exception:
            raise RuntimeError("Uploading the website artifact failed. No deployment was started.") from None
        job_id = deployment["jobId"]
        aws("amplify", "start-deployment", "--app-id", app_id, "--branch-name", branch, "--job-id", job_id)
        wait_for_job(app_id, branch, job_id)
    print(f"Deployed Ryte People: {origin}", flush=True)


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, KeyError, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error)) from None
