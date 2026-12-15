# Sankat Meter frontend

Sankat Meter's frontend uses the Next.js App Router, strict TypeScript, Tailwind
CSS, Geist, and the shared black-and-white design system. It includes the
landing, paper-trading, portfolio, calibration, and trade-review experiences.
For the full project description and architecture, see the root README.

## Run locally

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Set `NEXT_PUBLIC_API_URL` in `.env.local` to the FastAPI base URL. It defaults
to `http://localhost:8000`.

## Validate

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```
