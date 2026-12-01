"""Offline reference policy: synthetic fixtures, not verified source provenance."""
from dataclasses import dataclass
from enum import Enum

class Finding(str, Enum):
    MATCH='MATCH'; EXCLUDED='EXCLUDED'; UNKNOWN='UNKNOWN'
    SUPPORT='SUPPORT'; CONTRADICT='CONTRADICT'; IRRELEVANT='IRRELEVANT'

@dataclass(frozen=True)
class Evidence:
    authority: str
    record: str
    revision: str
    finding: Finding

def canonical(rows, allowed):
    unique = {}
    for row in rows:
        if row.authority not in allowed or not row.record or not row.revision:
            raise ValueError('untrusted or incomplete evidence identity')
        key = (row.authority, row.record, row.revision)
        if key in unique and unique[key] != row.finding:
            raise ValueError('conflicting evidence identity')
        unique[key] = row.finding
    return unique

def recall_disposition(rows, required_revision):
    """Scope only, never a declaration that a product is safe."""
    unique = canonical(rows, {'FDA'})
    current = [finding for (_,_,revision), finding in unique.items() if revision == required_revision]
    if any(f not in {Finding.MATCH, Finding.EXCLUDED, Finding.UNKNOWN} for f in current):
        raise ValueError('invalid recall finding')
    if Finding.MATCH in current:
        return 'HOLD_MATCH'
    if not current or Finding.UNKNOWN in current:
        return 'HOLD_UNKNOWN'
    return 'OUT_OF_SCOPE_OF_REVIEWED_NOTICE'
