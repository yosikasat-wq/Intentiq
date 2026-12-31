# IntentIQ 

**Vague request in. Clear brief out.**

IntentIQ turns a client’s rough message into a structured project brief. It separates what the client actually said from what is unclear or missing, and quotes the evidence. Built by **Team COFDY**.

## The problem

Client requests are often short, vague or contradictory. Assumptions quietly become features, gaps surface late and the scope keeps moving. IntentIQ helps freelancers and developers settle these points before building.

## Features

- **Requirement classification:** findings are marked Confirmed, Unclear or Missing.
- **Quoted evidence:** each confirmed finding links back to the client’s own words.
- **Planning aids:** deliverables, prioritised questions, draft acceptance checks and two contrasting builds.
- **Editable brief:** edit, move, add or remove items, then approve.
- **Export:** editable PDF, Markdown, copy, or a share link that lasts 30 days.
- **Privacy checks:** pattern-based redaction (keys, passwords, email, UPI, Aadhaar, PAN, phone) and name detection with Presidio.
- **Optional accounts:** profile, approved briefs with version history, and password recovery codes.
- **Tamil–English input:** mixed-language requests are accepted.

## How it works

1. The request is redacted and checked for private data.
2. After you approve, a LangGraph pipeline runs on Groq:
   - extract the stated requirements
   - find ambiguities and gaps in parallel
   - verify the findings against the whole request
   - generate questions, checks and build options
3. An **evidence gate** drops any stated or unclear finding whose quote is not found in the request.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, pdf-lib |
| Backend | Python 3.12, FastAPI, Pydantic, LangGraph |
| AI and privacy | Groq, Presidio, spaCy (`en_core_web_md`) |
| Database | PostgreSQL (deployed), SQLite (local) |
| Testing and CI | Pytest, GitHub Actions, Gitleaks |

## Run locally

You need Python 3.12, Node.js 20 and a [Groq API key](https://console.groq.com).

**Terminal 1: backend** (Windows PowerShell)

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt pytest
$env:GROQ_API_KEY="your_key_here"
python -m uvicorn api.index:app --reload
```

On macOS or Linux, use `source .venv/bin/activate` and `export GROQ_API_KEY=your_key_here`.

**Terminal 2: frontend**

```bash
npm install
npm run dev
```

**Tests**

```bash
python -m pytest
```

## Deploy on Vercel

1. Import this repository into Vercel.
2. Add a Postgres database (for example Neon) so that `DATABASE_URL` is set.
3. Add `GROQ_API_KEY` under Environment Variables.
4. Redeploy. Tables are created on first use.

## Configuration

| Variable | Purpose | Default |
| --- | --- | --- |
| `GROQ_API_KEY` | Groq access (required) | none |
| `DATABASE_URL` | Postgres connection (required on Vercel) | SQLite locally |
| `MODEL_SMALL` | Extraction and ambiguity model | `openai/gpt-oss-20b` |
| `MODEL_BIG` | Gap analysis and planning model | `openai/gpt-oss-120b` |
| `MODEL_VERIFY` | Verification model | `qwen/qwen3.8-27b` |
| `LIMIT_PER_USER` | Analyses per user per 10 minutes | 5 |
| `LIMIT_PER_DAY` | Analyses per day, all users | 100 |
| `SAVE_LIMIT_PER_USER` | Link saves per user per 10 minutes | 10 |
| `MAX_SAVED_LINKS` | Saved links held at once | 1000 |

## Limitations

- Results are AI-assisted. Confirm every finding with the client.
- AI accuracy has not been measured.
- Name detection is English-based and can miss names or flag ordinary words.
- The PDF export shows Tamil, curly quotes and ₹ as `?`. Use Markdown to keep them.
- Anyone who has a share link can read that brief.
- Email addresses are not verified at sign-up.

## Privacy

Do not paste secrets or sensitive personal data. Review the text before approving, because approved text is sent to Groq for analysis.
