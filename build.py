#!/usr/bin/env python3
"""Compile Open Language Garden modular sources into standalone index.html."""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
DESKTOP_PREVIEW = pathlib.Path("/Users/mandy/Desktop/语言的花园-开源公开版.html")

html = (SRC / "template.html").read_text(encoding="utf-8")
replacements = {
    "/*__INLINE_CSS__*/": (SRC / "styles.css").read_text(encoding="utf-8"),
    "/*__INLINE_OPEN_DATA__*/": (SRC / "open_garden_data.js").read_text(encoding="utf-8"),
    "/*__INLINE_CET4_SETS__*/": (SRC / "cet4_sets.js").read_text(encoding="utf-8"),
    "/*__INLINE_CET4_TRANS_HUB__*/": (SRC / "cet4_trans_hub.js").read_text(encoding="utf-8"),
    "/*__INLINE_CET4_WRITING_COACH__*/": (SRC / "cet4_writing_coach.js").read_text(encoding="utf-8"),
    "/*__INLINE_APP__*/": (SRC / "app.js").read_text(encoding="utf-8"),
}

for placeholder, content in replacements.items():
    assert placeholder in html, f"Missing placeholder: {placeholder}"
    html = html.replace(placeholder, content)

assert "__INLINE_" not in html, "Unreplaced __INLINE_ placeholder found!"

out_index = ROOT / "index.html"
out_index.write_text(html, encoding="utf-8")

if DESKTOP_PREVIEW.parent.exists():
    DESKTOP_PREVIEW.write_text(html, encoding="utf-8")

print(f"Built {out_index} ({len(html.encode('utf-8')):,} bytes)")
if DESKTOP_PREVIEW.exists():
    print(f"Synced Desktop preview: {DESKTOP_PREVIEW}")
