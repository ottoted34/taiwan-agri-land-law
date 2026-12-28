"""Nested undo logs for the sync's single writer. Only touched files use memory."""
from __future__ import annotations

import os
import tempfile
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path

_JOURNALS: ContextVar[tuple[dict[Path, bytes | None], ...]] = ContextVar("journals", default=())


class RecoveryError(RuntimeError):
    """An unsuccessful rollback must halt the sync."""


@contextmanager
def atomic_output(path: Path, *, binary=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-")
    try:
        with os.fdopen(fd, "wb" if binary else "w", encoding=None if binary else "utf-8") as f:
            yield f
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)


def remember(path: Path) -> None:
    pending = [journal for journal in _JOURNALS.get() if path not in journal]
    if pending:
        try:
            original = path.read_bytes()
        except FileNotFoundError:
            original = None
        for journal in pending:
            journal[path] = original


def delete_json(path: Path) -> None:
    remember(path)
    path.unlink(missing_ok=True)


@contextmanager
def transaction():
    journal = {}
    token = _JOURNALS.set((*_JOURNALS.get(), journal))
    try:
        yield
    except BaseException:
        errors = []
        for path, original in reversed(journal.items()):
            try:
                if original is None:
                    path.unlink(missing_ok=True)
                else:
                    with atomic_output(path, binary=True) as f:
                        f.write(original)
            except OSError as exc:
                errors.append(str(exc))
        if errors:
            raise RecoveryError(f"無法回復 {len(errors)} 個檔案：{errors[0]}")
        raise
    finally:
        _JOURNALS.reset(token)
