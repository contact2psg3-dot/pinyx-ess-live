# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Isolated Payroll workflow acceptance

In an ESS preview, set `VITE_ESS_WORKFLOW_STAGING=true` together with `VITE_ESS_STAGING_DATA_URL`, `VITE_ESS_STAGING_PUBLISHABLE_KEY`, and `VITE_ESS_STAGING_API_ORIGIN`. Use only the publishable key for the isolated Payroll data project. Its deployed API must be bound to that same project, allow the ESS preview origin, and have the Payroll capabilities and private `ess-request-documents` bucket active. A separate URL alone does not establish isolation; Payroll must confirm the hosted deployment binding before test sign-in.

Sign in using isolated test accounts, then verify employee submissions and private document readback, manager forwarding to the eligible recipient, HR/Admin approval, selected Accounts final decision, denied access for unrelated employees/managers, and readback in both apps. Do not test these writes with live employee accounts or publish before hosted acceptance passes.

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
