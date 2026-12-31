# IntentIQ (Team COFDY)

## Run locally
    pip install -r requirements.txt pytest
    export GROQ_API_KEY=your_key
    python -m uvicorn api.index:app --reload
    # second terminal
    npm install && npm run dev
    python -m pytest

Confirm the model names and limits in the Groq console. Override with MODEL_SMALL, MODEL_BIG, MODEL_VERIFY.

## Deploy
1. Push to GitHub and import into Vercel.
2. In the Vercel project, add a Postgres database (for example Neon from the Marketplace) so that DATABASE_URL is set. Remove any old DB_PATH.
3. Set GROQ_API_KEY, then redeploy. Tables are created on first use.

Locally, SQLite is used when DATABASE_URL is not set.
Name detection uses Presidio with the en_core_web_md model (English; it can miss some names, so review the text).

## Not built
Living brief and change impact, Gmail extension, decision impact and dependency map (excluded).
Email verification (needs an email service).
AI accuracy is unmeasured: review tests/requests.jsonl, then run python -m tests.evaluate.
Rate limits: LIMIT_PER_USER (5 per 10 min), LIMIT_PER_DAY (100), SAVE_LIMIT_PER_USER (10 per 10 min), MAX_SAVED_LINKS (1000).

## Tools used
React, TypeScript, Vite, pdf-lib, FastAPI, Pydantic, LangGraph, Groq, Presidio, PostgreSQL, SQLite, Pytest.
