"""Regression tests for failures that must block documentation CI."""

import importlib.util
from pathlib import Path
import tempfile
import unittest


SPEC = importlib.util.spec_from_file_location(
    "check_docs", Path(__file__).resolve().parents[1] / "check_docs.py"
)
CHECK_DOCS = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CHECK_DOCS)


class DocumentationValidationTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        (self.root / "specs").mkdir()
        self.write("README.md", "# Project\n\n[Rules](specs/rules.md#rounds)\n")
        self.write("specs/rules.md", "# Rules\n\n[Home](../README.md)\n\n## Rounds\n")

    def write(self, name, text):
        (self.root / name).write_text(text, encoding="utf-8")

    def check(self):
        return CHECK_DOCS.check_documents(self.root, required=("README.md", "specs/rules.md"))

    def test_nested_links_and_heading_are_valid(self):
        self.assertEqual([], self.check())

    def test_removed_required_document_blocks_validation(self):
        (self.root / "specs/rules.md").unlink()
        errors = "\n".join(self.check())
        self.assertIn("Missing required document: specs/rules.md", errors)
        self.assertIn("missing link target", errors)

    def test_renamed_heading_blocks_validation(self):
        self.write("specs/rules.md", "# Rules\n\n[Home](../README.md)\n\n## New name\n")
        self.assertIn("missing heading", "\n".join(self.check()))

    def test_external_or_self_links_do_not_satisfy_document_relationship(self):
        self.write("specs/rules.md", "# Rules\n\n[Web](https://example.com) [Self](#rounds)\n\n## Rounds\n")
        self.assertIn("must link to another", "\n".join(self.check()))

    def test_examples_do_not_count_as_links(self):
        self.write("specs/rules.md", "# Rules\n\n```md\n[Home](../README.md)\n```\n\n## Rounds\n")
        self.assertIn("must link to another", "\n".join(self.check()))

    def test_links_outside_repository_are_rejected(self):
        self.write("README.md", "# Project\n\n[Outside](../outside.md)\n")
        self.assertIn("link escapes repository", "\n".join(self.check()))

    def test_missing_title_is_rejected(self):
        self.write("specs/rules.md", "[Home](../README.md)\n\n## Rounds\n")
        self.assertIn("missing document title", "\n".join(self.check()))

    def test_generated_artifact_docs_are_ignored(self):
        for directory in ("node_modules", "test-results", "playwright-report"):
            with self.subTest(directory=directory):
                (self.root / directory).mkdir()
                self.write(f"{directory}/README.md", "generated or third-party text")
                self.assertEqual([], self.check())

    def test_valid_duplicate_heading_anchors(self):
        self.write("README.md", "# Project\n\n[Rules](specs/rules.md#rounds-1)\n")
        self.write("specs/rules.md", "# Rules\n\n[Home](../README.md)\n\n## Rounds\n\n## Rounds\n")
        self.assertEqual([], self.check())


if __name__ == "__main__":
    unittest.main()
