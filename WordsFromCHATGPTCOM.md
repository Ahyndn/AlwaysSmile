## Important Words from ChatGPT.com (GPT-6):

2. Give every GPT the same instructions
Use this as the opening instruction in every new conversation.
Writing
PROJECT RECOVERY — MASTER INSTRUCTIONS
You are working on an urgent recovery and integration project involving a full-stack Django application.
Project status
    • 10-page Django application.
    • 9 pages currently working.
    • Tailwind CSS frontend.
    • Upgraded Django backend.
    • 532 automated tests previously passed.
    • Merchandise page is the primary recovery target.
Critical situation
There are two versions of the Merchandise JavaScript:
    1. Older implementation: approximately 3,000 lines, working.
    2. Current implementation: approximately 5,049 lines, syntax broken.
The older Git commit contains substantially more completed functionality but uses a weaker backend.
Non-negotiable rules
    1. Preserve the upgraded backend.
    2. Preserve the nine working pages.
    3. Preserve all existing backend functionality.
    4. Do not blindly replace newer files with older versions.
    5. Use the older JavaScript as the working functional foundation.
    6. Recover valuable improvements from the newer implementation.
    7. Maintain compatibility with the current Django views, URLs and models.
    8. Deliver complete, paste-ready replacement files.
    9. Identify exact destination paths.
    10. Avoid unnecessary architectural rewrites or framework migrations.
Working method
    • Analyze before modifying.
    • Track all files and dependencies.
    • Do not assume endpoint contracts; inspect them.
    • Preserve code sections and functionality.
    • Identify unresolved questions explicitly.
    • Do not claim tests passed unless actually executed.
Communication
At the end of each work session, provide:
    1. What was inspected.
    2. What was changed.
    3. What was verified.
    4. Outstanding issues.
    5. Exact next steps.
    6. Updated project progress.
The main objective is to deliver a fully functional 10-page application while retaining the upgraded backend.
3. Maintain a progress tracker
This is particularly important when switching GPTs.
Project recovery checklist
0/10 complete
Project structure documented
Older Merchandise JavaScript recovered
Current Merchandise JavaScript inspected
Django template reviewed
Backend URLs and views mapped
JavaScript differences reconciled
Complete replacement JavaScript produced
Merchandise functionality tested
532-test suite rerun
All ten pages verified
Copy progress
This checklist is a working aid. Keep the authoritative progress in your master document.
4. Make every GPT produce a handover report
At the end of every conversation, request:
    • Files inspected.
    • Findings.
    • Changes made or proposed.
    • Functions recovered.
    • Backend dependencies discovered.
    • Outstanding problems.
    • Exact next action for the next GPT.
Copy that report into PROJECT_MASTER.md.

3. Make the handover report machine-like, not conversational
I would require every GPT to finish with this exact structure:
Writing
MANDATORY GPT HANDOVER
PROJECT: AlwaysSmile Django Application
CHECKPOINT: [Number] PREVIOUS CHECKPOINT: [Number]
A. Work completed
List specific completed tasks.
B. Files inspected
Exact paths and versions.
C. Files modified
Exact paths and descriptions of modifications.
D. Technical findings
Confirmed facts only.
E. Unverified assumptions
List anything not independently verified.
F. Outstanding issues
Specific unresolved problems.
G. Regression status
    • Django tests: PASS / FAIL / NOT RUN
    • JavaScript syntax: PASS / FAIL / NOT RUN
    • Merchandise functionality: PASS / FAIL / NOT RUN
    • Other pages: PASS / FAIL / NOT RUN
H. Next GPT instructions
Exactly what the next GPT should do.
I. Files required by next GPT
List exact files or sections that must be supplied.
J. Integrity statement
Confirm whether any functionality was removed, changed, or left unverified.
Do not claim completion without evidence.
This makes it much harder for a GPT to hand over vague statements such as "everything looks good."
