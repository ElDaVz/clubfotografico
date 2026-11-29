"""Validate the repository's Markdown document graph without dependencies."""

from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit


REQUIRED = (
    "AGENTS.md", "README.md", "architecture.md", "specs/README.md",
    "specs/membership.md", "specs/competitions.md", "specs/judging.md",
    "specs/standings.md", "specs/awards.md", "specs/media.md",
    "specs/publishing.md", "specs/delivery.md", "specs/identity.md", "specs/onboarding.md",
)
EXCLUDED = {
    ".git", ".agents", ".aws", ".codex", "node_modules", ".next",
    ".venv", "dist", "coverage", "test-results", "playwright-report",
}
INLINE_LINK = re.compile(r"!?\[[^\]\n]*\]\(([^)\n]+)\)")


def prose(text):
    """Exclude fenced code and inline code from documentation links/headings."""
    lines = []
    fence = None
    for line in text.splitlines():
        marker = re.match(r"^\s{0,3}(`{3,}|~{3,})", line)
        if marker:
            token = marker.group(1)
            if fence is None:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence):
                fence = None
            continue
        if fence is None:
            lines.append(re.sub(r"`+[^`]*`+", "", line))
    return "\n".join(lines)


def heading_ids(text):
    ids = set()
    for heading in re.findall(r"^#{1,6}\s+(.+?)\s*#*\s*$", prose(text), re.M):
        slug = re.sub(r"[^\w\- ]", "", heading.lower()).replace(" ", "-")
        candidate = slug
        suffix = 0
        while candidate in ids:
            suffix += 1
            candidate = f"{slug}-{suffix}"
        ids.add(candidate)
    return ids


def check_documents(root, required=REQUIRED):
    root = Path(root).resolve()
    errors = []
    for name in required:
        if not (root / name).is_file():
            errors.append(f"Missing required document: {name}")

    documents = sorted(
        path for path in root.rglob("*.md")
        if not EXCLUDED.intersection(path.relative_to(root).parts)
    )
    for document in documents:
        label = str(document.relative_to(root))
        if not document.resolve().is_relative_to(root):
            errors.append(f"{label}: document escapes repository")
            continue
        text = document.read_text(encoding="utf-8")
        if not re.search(r"^#\s+\S", prose(text), re.M):
            errors.append(f"{label}: missing document title")
        has_neighbor = False
        for match in INLINE_LINK.finditer(prose(text)):
            destination = match.group(1).strip()
            if destination.startswith("<") and destination.endswith(">"):
                destination = destination[1:-1]
            url = urlsplit(destination)
            if url.scheme or url.netloc:
                continue
            target = (document.parent / unquote(url.path)).resolve() if url.path else document.resolve()
            if not target.is_relative_to(root):
                errors.append(f"{label}: link escapes repository: {destination}")
                continue
            if not target.is_file():
                errors.append(f"{label}: missing link target: {destination}")
                continue
            if target.suffix == ".md":
                if target != document.resolve() and not match.group(0).startswith("!"):
                    has_neighbor = True
                if url.fragment and unquote(url.fragment) not in heading_ids(target.read_text(encoding="utf-8")):
                    errors.append(f"{label}: missing heading: {destination}")
        if not has_neighbor:
            errors.append(f"{label}: must link to another repository Markdown document")
    return errors


def main():
    root = Path(__file__).resolve().parents[1]
    errors = check_documents(root)
    if errors:
        print("Documentation validation failed:\n" + "\n".join(errors), file=sys.stderr)
        return 1
    print("Documentation titles, required files, and local links are valid.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
