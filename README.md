# LeadDesk | B2B prospect qualification and outreach

## Browser demo

The docs folder contains a standalone browser version. Open docs/index.html or publish the docs folder through GitHub Pages. It uses fictional examples and templates, with edits stored in the visitor’s browser. No uploaded data is transmitted by the app. Use only sample data in the demo. The repository root contains the complete local version with Ollama, n8n and SQLite.

## Local application

A private, single-user workspace for prospect qualification and draft review. Built with Node.js, SQLite, vanilla JavaScript and Ollama. Includes an optional n8n trigger. No API keys, cloud account or npm dependencies. The app never sends email.

## Start on a Mac

1. Unzip the package. Keep all files together. Use Node.js 24 LTS or Node 22.13+ with built-in node:sqlite. Use the same Ollama app and llama3.2:1b model as your earlier n8n run.
2. Open Ollama. Double-click Start.command in Finder. Keep the terminal open. If macOS prevents launching a downloaded script, open the extracted folder in VS Code and run npm start in its terminal. Open http://127.0.0.1:4317 if needed. No npm install is required.
3. The top-right status should say Ollama ready. If the model is missing, run ollama pull llama3.2:1b in a separate terminal. After Ollama starts, click the status badge to recheck.
4. Click Load 8 samples, then Generate drafts. Wait for the counter to finish. Expect three drafts and five held records. The sample companies, data and example.org links are fictional. Keep these out of real outreach.
5. Select each account and check its source, question, product statement and tone. Edit and press Approve locally. Export approved drafts downloads a CSV. Save for review returns an approved draft to review. Regenerate replaces an existing review draft. Approving does not send anything.
6. Stop the server with Control+C. Restarting loads your saved records. Do not open index.html directly or use GitHub Pages for this local app.

## Personal data and imports

Import UTF-8 CSV with the six headers from Prospects.csv or use Add prospect. Use yes for opt-outs and no only when confirmed. A source must be a complete HTTP(S) URL. Write a factual signal as a short clause containing the company name. Each import appends records. The limit is 500 per import and 5,000 per workspace. Missing information is held for research. Add a corrected row to qualify a previously incomplete record.

A yes blocks every record with that normalized company name and clears its stored drafts. A later no cannot reverse it. Duplicate matching uses company and role, ignoring case and repeated whitespace. The first eligible row wins. Repeated imports leave duplicate rows visible for auditing. To isolate a real dataset from the sample data, stop the server and run this in the project folder:

    LEADDESK_HOME="$HOME/.leaddesk-real" npm start

Use the same command on subsequent runs for that workspace. The default database is ~/.leaddesk-local/leads.sqlite. Back it up only when the server is stopped. It contains plain local data. Do not share your database, private CSVs or real prospects on GitHub. The server binds only to 127.0.0.1. Use it on a trusted single-user machine. Do not expose the port publicly.

## Design and limitations

Each eligible account needs 40 points for sector, 25 for the buyer role and 35 for a recognized signal. These rules are illustrative, not statistical predictions. A score of 100 is necessary but insufficient. Eligibility also requires complete information, no opt-out and a unique company-role pair.

LeadDesk asks llama3.2:1b for one buyer-focused question at a time using the Ollama endpoint on 127.0.0.1:11434. The rest of the email uses controlled copy in engine.js. The question must match the topic, perspective, word limit and punctuation rules. If generation times out, the model is unavailable or a question fails the checks, a topic-specific template is used and labelled Template. A per-record timeout is 120 seconds. Stop after current draft lets the in-flight request finish. Human review is still necessary. Model output, source accuracy and your right to make product claims cannot be verified automatically.

## Optional n8n

This package replaces the separate sample-only workflows. Do not add nodes to an older workflow. Import LeadDesk_n8n.json into a new blank workflow in n8n running directly on the same Mac. Keep the LeadDesk server running at its default address. Add Ready prospects in the dashboard. Execute the workflow instead of clicking Generate drafts. It triggers the same batch using a local HTTP POST. The n8n result confirms the batch started. Progress and drafts appear in LeadDesk. If there are no Ready records, a new batch is refused to avoid rewriting saved work. Running the dashboard does not require n8n.

## Tests and GitHub

Run npm test in this folder. Tests use temporary data and a simulated Ollama service, without changing your workspace. Port 4319 must be free. The optional workflow request is exercised as HTTP. These tests do not run n8n or download a model. Upload only the extracted source files and the fictional Prospects.csv to your repository. The earlier static demo and cloud workflow are separate projects and are not required here.
