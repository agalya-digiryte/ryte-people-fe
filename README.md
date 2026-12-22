# Ryte People frontend

Next.js application organized by feature:

- `src/app`: routes and the application layout.
- `src/features`: feature-specific views and behavior.
- `src/components`: reusable UI.
- `src/styles.css`: global styles.

Next.js App Router provides routes for the workspace, sign-in, password recovery, verification, and the design system. Cognito is configured in the client using `NEXT_PUBLIC_COGNITO_USER_POOL_ID` and `NEXT_PUBLIC_COGNITO_CLIENT_ID`; see `.env.example`.

Set `NEXT_PUBLIC_API_URL` to the backend API URL including its stage. The default points to the existing dev API. The workspace loads account access from `/user/get-user` using the Cognito ID token. For a hosted frontend, configure the backend `CorsAllowOrigin` to its exact origin.

Requires Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

Run `npm run typecheck` and `npm run build` to validate. Use `npm start` to serve the production build locally.

Azure `dev` to Amplify deployment: [setup and deployment flow](docs/amplify-azure-dev.md).
