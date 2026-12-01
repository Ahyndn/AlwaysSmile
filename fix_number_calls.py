
from pathlib import Path
import re
import shutil

file = Path("static/js/merchandise.js")

source = file.read_text(encoding="utf-8")

# Match standalone number() calls, excluding utils.number()
pattern = re.compile(r'(?<![\w$.])number(?=\s*\()')

matches = list(pattern.finditer(source))

# Preserve the utility method definition at line 134
calls = [
    match for match in matches
    if source.count("\n", 0, match.start()) + 1 != 134
]

if len(matches) != 18 or len(calls) != 17:
    raise SystemExit(
        f"STOP: Expected 18 matches including definition "
        f"and 17 calls. Found {len(matches)} matches "
        f"and {len(calls)} calls. No changes made."
    )

# Create backup
backup = file.with_suffix(".js.bak")
shutil.copy2(file, backup)

# Replace calls, preserving definition
updated = pattern.sub(
    lambda match: (
        match.group(0)
        if source.count("\n", 0, match.start()) + 1 == 134
        else "utils.number"
    ),
    source
)

file.write_text(updated, encoding="utf-8")

print("SUCCESS: 17 standalone number() calls corrected.")
print("Line 134 utility definition preserved.")
print(f"Backup created: {backup}")
