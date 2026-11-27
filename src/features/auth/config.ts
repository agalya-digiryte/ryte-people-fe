import { Amplify } from "aws-amplify";

Amplify.configure({ Auth: { Cognito: {
  userPoolId: process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID || "ap-south-1_DkeGEKMS7",
  userPoolClientId: process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID || "7nk2rga5r4n56tvpp225gotc7a",
} } });
