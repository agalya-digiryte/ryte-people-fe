# Ryte People frontend

React single-page application organized by feature:

- `src/App.tsx`: browser routes.
- `src/features`: feature-specific views and behavior.
- `src/components`: reusable UI.
- `src/main.tsx`: React entry point and global styles.

Vite provides the development server and production build. React Router preserves the routes for sign-in, password recovery, verification, and the design system.

Requires Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

Run `npm run typecheck` and `npm run build` to validate. Use `npm run preview` to serve the production build locally.
