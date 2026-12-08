import { Amplify } from "aws-amplify";

const appOrigin = typeof window === "undefined" ? "http://localhost:3000" : window.location.origin;
const appUrl = `${appOrigin}${process.env.NEXT_PUBLIC_GITHUB_PAGES === "true" ? "/ryte-people-fe/" : ""}`;

Amplify.configure({ Auth: { Cognito: {
  userPoolId: process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID || "ap-south-1_DkeGEKMS7",
  userPoolClientId: process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID || "",
  loginWith: {
    oauth: {
      domain: process.env.NEXT_PUBLIC_COGNITO_DOMAIN || "ap-south-1dkegekms7.auth.ap-south-1.amazoncognito.com",
      scopes: ["openid", "email"],
      redirectSignIn: [appUrl],
      redirectSignOut: [appUrl],
      responseType: "code",
    },
  },
} } });
