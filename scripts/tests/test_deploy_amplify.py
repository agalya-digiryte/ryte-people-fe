import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, MagicMock
import zipfile

spec = importlib.util.spec_from_file_location("deploy", Path(__file__).resolve().parents[1] / "deploy-amplify.py")
deploy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deploy)


class AmplifyDeploymentTests(unittest.TestCase):
    def test_archive_contains_site_contents_without_parent_folder(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / "out"
            (root / "login").mkdir(parents=True)
            for name in ("index.html", "login/index.html", "404.html"):
                (root / name).write_text("test")
            archive = Path(temporary) / "site.zip"
            deploy.package_site(root, archive)
            with zipfile.ZipFile(archive) as bundle:
                self.assertEqual(set(bundle.namelist()), {"index.html", "login/index.html", "404.html"})

    def test_missing_export_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            with self.assertRaisesRegex(RuntimeError, "Missing static artifact"):
                deploy.package_site(temporary, Path(temporary) / "site.zip")

    def test_failed_and_timed_out_jobs_do_not_report_success(self):
        with patch.object(deploy, "aws", return_value={"job": {"summary": {"status": "FAILED"}}}):
            with self.assertRaisesRegex(RuntimeError, "FAILED"):
                deploy.wait_for_job("dapp", "dev", "1")
        with patch.object(deploy, "aws") as aws:
            with self.assertRaisesRegex(RuntimeError, "Timed out"):
                deploy.wait_for_job("dapp", "dev", "1", timeout=0)
            aws.assert_not_called()

    def test_waits_until_amplify_finishes(self):
        statuses = [{"job": {"summary": {"status": status}}} for status in ("RUNNING", "SUCCEED")]
        with patch.object(deploy, "aws", side_effect=statuses) as aws, patch.object(deploy.time, "sleep"):
            deploy.wait_for_job("dapp", "dev", "1")
            self.assertEqual(aws.call_count, 2)

    def test_wrong_account_or_branch_never_starts_a_deployment(self):
        with patch.dict(os.environ, {"AMPLIFY_BRANCH": "main"}), patch.object(deploy, "aws") as aws:
            with self.assertRaisesRegex(RuntimeError, "only the dev"):
                deploy.main()
            aws.assert_not_called()
        with patch.dict(os.environ, {"AMPLIFY_BRANCH": "dev", "EXPECTED_AWS_ACCOUNT_ID": "315208930291"}), patch.object(deploy, "aws", return_value={"Account": "000000000000"}) as aws:
            with self.assertRaisesRegex(RuntimeError, "unexpected AWS account"):
                deploy.main()
            self.assertEqual(aws.call_count, 1)

    def test_success_deploys_the_validated_artifact_and_waits(self):
        origin = "https://dev.dapp.amplifyapp.com"
        responses = [
            {"Account": "315208930291"},
            {"Stacks": [{"Outputs": [{"OutputKey": "FrontendAmplifyAppId", "OutputValue": "dapp"}]}]},
            {"app": {"platform": "WEB", "defaultDomain": "dapp.amplifyapp.com"}},
            {"branch": {}},
            {"UserPoolClient": {"CallbackURLs": [origin], "LogoutURLs": [origin]}},
            {"Stacks": [{"Parameters": [{"ParameterKey": "CorsAllowOrigin", "ParameterValue": origin}]}]},
            {"jobId": "1", "zipUploadUrl": "https://upload.example.test/site"},
            {"jobSummary": {"status": "PENDING"}},
        ]
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "login").mkdir()
            for name in ("index.html", "login/index.html", "404.html"):
                (root / name).write_text("test")
            env = {"AMPLIFY_BRANCH": "dev", "EXPECTED_AWS_ACCOUNT_ID": "315208930291", "NEXT_PUBLIC_COGNITO_USER_POOL_ID": "pool", "NEXT_PUBLIC_COGNITO_CLIENT_ID": "client", "AMPLIFY_ARTIFACT_DIR": temporary}
            with patch.dict(os.environ, env), patch.object(deploy, "aws", side_effect=responses) as aws, patch.object(deploy.urllib.request, "urlopen") as upload, patch.object(deploy, "wait_for_job") as wait:
                deploy.main()
                upload.assert_called_once()
                request = upload.call_args.args[0]
                self.assertEqual(request.method, "PUT")
                self.assertTrue(request.data.startswith(b"PK"))
                wait.assert_called_once_with("dapp", "dev", "1")
                self.assertEqual(aws.call_args.args[:2], ("amplify", "start-deployment"))

    def test_incorrect_backend_origin_prevents_publishing(self):
        origin = "https://dev.dapp.amplifyapp.com"
        responses = [
            {"Account": "315208930291"},
            {"Stacks": [{"Outputs": [{"OutputKey": "FrontendAmplifyAppId", "OutputValue": "dapp"}]}]},
            {"app": {"platform": "WEB", "defaultDomain": "dapp.amplifyapp.com"}},
            {"branch": {}},
            {"UserPoolClient": {"CallbackURLs": [origin], "LogoutURLs": [origin]}},
            {"Stacks": [{"Parameters": [{"ParameterKey": "CorsAllowOrigin", "ParameterValue": "https://old.example.com"}]}]},
        ]
        env = {"AMPLIFY_BRANCH": "dev", "EXPECTED_AWS_ACCOUNT_ID": "315208930291", "NEXT_PUBLIC_COGNITO_USER_POOL_ID": "pool", "NEXT_PUBLIC_COGNITO_CLIENT_ID": "client"}
        with patch.dict(os.environ, env), patch.object(deploy, "aws", side_effect=responses) as aws:
            with self.assertRaisesRegex(RuntimeError, "CorsAllowOrigin"):
                deploy.main()
            self.assertFalse(any(call.args[:2] == ("amplify", "create-deployment") for call in aws.call_args_list))

    def test_missing_callback_prevents_upload_and_deployment(self):
        responses = [
            {"Account": "315208930291"},
            {"Stacks": [{"Outputs": [{"OutputKey": "FrontendAmplifyAppId", "OutputValue": "dapp"}]}]},
            {"app": {"platform": "WEB", "defaultDomain": "dapp.amplifyapp.com"}},
            {"branch": {}},
            {"UserPoolClient": {"CallbackURLs": [], "LogoutURLs": []}},
        ]
        env = {"AMPLIFY_BRANCH": "dev", "EXPECTED_AWS_ACCOUNT_ID": "315208930291", "NEXT_PUBLIC_COGNITO_USER_POOL_ID": "pool", "NEXT_PUBLIC_COGNITO_CLIENT_ID": "client"}
        with patch.dict(os.environ, env), patch.object(deploy, "aws", side_effect=responses) as aws, patch.object(deploy.urllib.request, "urlopen") as upload:
            with self.assertRaisesRegex(RuntimeError, "CallbackURLs"):
                deploy.main()
            self.assertFalse(any(call.args[:2] == ("amplify", "create-deployment") for call in aws.call_args_list))
            upload.assert_not_called()


if __name__ == "__main__":
    unittest.main()
