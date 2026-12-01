# Reserved questions

47 questions in 36 families, none shared with `dev.json`, written apart from the implementation and kept encrypted
outside this repository until the single final run. Until then only their hashes are here.

- `eval/reserved/MANIFEST.sha256`: SHA-256 of the reserved file, of `eval/rubric.md` and of every corpus document at
  the time the questions were written.
- `eval/reserved/MANIFEST.sha256.ots`: OpenTimestamps proof that the manifest existed on 2026-12-01.

Check the date of the manifest:

```bash
uvx --from opentimestamps-client ots verify eval/reserved/MANIFEST.sha256.ots
```

Or drop both files on https://opentimestamps.org. The proof confirms once the stamp is in a Bitcoin block, a few
hours after it was made.

Check the files against it, with the reserved file at `eval/reserved/reserved.json` (published after the final run):

```bash
sha256sum -c eval/reserved/MANIFEST.sha256
```

Before it is published, `sha256sum -c --ignore-missing eval/reserved/MANIFEST.sha256` checks the rubric and the
corpus. A corpus line that does not match shows a document changed after the stamp; the Prova page (`/proof`) states
the difference.
