# Project: Sankat Meter
A paper-trading simulator that shows the probability of loss before a trade is confirmed.

## Product rules
- Educational simulation only, virtual money. Never give buy or sell recommendations. Show a disclaimer next to every risk result.
- Honesty about uncertainty is the core feature: always show ranges and a confidence badge, never a single predicted price.

## Stack
- Backend: Python 3.12, FastAPI, Pydantic v2, NumPy, Pandas, SciPy, yfinance, SQLAlchemy with SQLite, cachetools, pytest, ruff.
- Frontend: Next.js (App Router), TypeScript strict mode, Tailwind CSS, GSAP with ScrollTrigger, Lenis, Recharts.

## Code rules
- Type hints everywhere in Python. No 'any' type in TypeScript.
- Simulation and risk code must be pure functions with no network or database calls, so they are easy to test.
- Every public function gets a short docstring stating inputs, outputs and assumptions.
- Validate all API input with Pydantic. Return clear error messages, never stack traces.
- Write or update tests with every feature. Never leave failing tests.
- Small files with one responsibility. No dead code, no TODO placeholders.

## Design rules (used when building the UI)
- Strict black and white, minimalist and professional. Background #000000, surfaces #0A0A0A and #111111, borders #262626, text #FFFFFF, muted text #A1A1A1.
- One functional accent: red #FF4D4D, used only for loss and danger states.
- Fonts: Geist Sans for text and headings, Geist Mono for numbers, tickers and code.
- Generous whitespace, 1px borders, no gradients, no shadows, no emojis.
- Animation: GSAP with ScrollTrigger on the landing page only, and always respect prefers-reduced-motion.
