"""Core result types. Verdicts come from explicit rules, never from an LLM."""

from enum import StrEnum
from typing import Any

from pydantic import BaseModel, model_validator


class Verdict(StrEnum):
    PASS = "pass"
    FAIL = "fail"
    INSUFFICIENT_INFO = "insufficient_info"


class Severity(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class CheckResult(BaseModel):
    check_id: str
    verdict: Verdict
    severity: Severity
    reason: str
    evidence: list[dict[str, Any]] = []

    @model_validator(mode="after")
    def fail_needs_evidence(self) -> "CheckResult":
        # Design rule 2: no evidence, no finding.
        if self.verdict == Verdict.FAIL and not self.evidence:
            raise ValueError("a failing CheckResult must carry evidence")
        return self
