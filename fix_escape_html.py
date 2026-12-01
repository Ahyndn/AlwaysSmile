
from pathlib import Path
import re
import shutil

file = Path("static/js/merchandise.js")

source = file.read_text(encoding="utf-8")

# Match standalone function calls, excluding method definitions
pattern = re.compile(
    r'(?<![\w$.])escapeHTML(?=\s*\()'
)

matches = list(pattern.finditer(source))

# Exclude the utility definition at line 124
calls = [
    m for m in matches
    if source.count("\n", 0, m.start()) + 1 != 124
]

if len(calls) != 15:
    raise SystemExit(
        f"STOP: Expected 15 calls, found {len(calls)}. "
        "No changes made."
    )

# Backup original file
backup = file.with_suffix(".js.bak")
shutil.copy2(file, backup)

# Replace only the 15 standalone calls
updated = pattern.sub(
    lambda m: (
        m.group(0)
        if source.count("\n", 0, m.start()) + 1 == 124
        else "utils.escapeHTML"
    ),
    source
)

file.write_text(updated, encoding="utf-8")

print("SUCCESS: 15 calls corrected.")
print("Line 124 utility definition preserved.")
print(f"Backup: {backup}")
