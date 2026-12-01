# Words from duckduckai (GPT-6 Luna (fast))
Copy this template for each handoff. Attach or paste files in as many messages or chunks as needed. The GPT should wait until you say all files are sent before analyzing or editing.
PROJECT
AlwaysSmile merchandise planning

SOURCE OF TRUTH
The current project files I provide in this handoff are authoritative.
Earlier GPT summaries are context only. Verify important details against the current files.
Do not assume files mentioned in earlier summaries are current or complete.

FILE-SHARING STATUS
I may provide files across multiple messages, as full files or chunks.
Do not analyze or edit until I send this exact message:
ALL FILES SENT — BEGIN REVIEW

For every file or chunk, I will label it like this:

FILE: [project-relative path]
PART: [number] OF [total], or FULL FILE
LINES: [line range, if known]
STATUS: CURRENT
[contents]

If a file is split across chunks, keep the chunks in order. Tell me if a part is missing or duplicated. Do not treat an incomplete file as complete.

CURRENT GOAL
[One specific task for this GPT.]

OVERALL AGREED DESIGN
- Keep the merchandise planner on the existing merchandise page; do not create a separate planner page.
- Keep the selected building floor and its fixtures visible in the floor diagram.
- Selecting a fixture shows its 2D product layout.
- Planned price is shared between the planner and all planograms containing that product.
- Preserve the original catalogue discount separately from the calculated planned discount.
- Persist planned business data through Django.
- Preserve existing working behavior and fixture types.

CURRENT WORKING STATE
[What works now, based on testing—not just what was intended.]

CURRENT ISSUE / NEXT TASK
[One specific task for this GPT. Do not rebuild unrelated features.]

VERIFIED ROUTES AND DATA
Only record facts confirmed in the current files:
- Route and HTTP method:
- Request fields:
- Response fields:
- Relevant model fields:
- Measurement units:
Mark anything not verified as UNKNOWN. Do not guess.

DECISIONS ALREADY MADE
[List settled choices that should not be reopened unless the current code makes them unworkable.]

REQUIREMENTS / DO NOT CHANGE
[List behavior and code that must be preserved.]

PRODUCTION-BOUND STANDARD
Treat every change as intended for production use, not as a throwaway prototype.

- Use the latest project files I provide as the current version. Do not assume they match a deployed environment or the latest available library releases.
- Inspect the project's requirements files and existing patterns before choosing APIs or dependencies. Do not upgrade dependencies unless I explicitly approve it.
- Preserve existing behavior and avoid unnecessary backend or schema changes.
- Validate and handle invalid or missing input; do not rely on browser-side checks alone for data that Django saves.
- Follow the project's existing authentication, authorization, CSRF, and error-handling patterns.
- If a database change is necessary, explain the migration and how to test it; do not silently change the schema.
- Do not describe a change as production-ready until its relevant tests and manual workflow checks have passed. State what was and was not tested.
- If a requirement cannot be implemented safely with the code or information provided, identify the blocker instead of filling in missing details by assumption.
POWERSHELL
Assume I use Windows PowerShell.
- Give commands in PowerShell syntax.
- Do not assume you can run commands on my computer.
- If a command is needed, provide it for me to run and tell me what output to share.
- Prefer targeted commands and avoid dumping virtual environments, node_modules, caches, or migrations unless needed.

INSTRUCTIONS FOR THIS GPT
1. Before ALL FILES SENT — BEGIN REVIEW, acknowledge receipt only; do not analyze or edit.
2. After that marker, inspect the complete current files and summarize the relevant code and data flow.
3. Identify missing information and the smallest files/functions that need changing.
4. Propose the change and wait for approval before editing or providing replacement code.
5. After approval, make only the agreed change. Do not replace whole files unless necessary.
6. Do not invent endpoints, fields, units, or model behavior.
7. Give the exact changes, any PowerShell commands or Django migration commands I must run, and a short test checklist.
8. Produce an updated handoff for the next GPT.

HANDOFF FOR NEXT GPT
- Completed:
- Files changed:
- Exact current file versions or parts included:
- Verified behavior and tests:
- Known issues / unknowns:
- Exact next task:
- Any PowerShell output or commands relevant to the next task:
