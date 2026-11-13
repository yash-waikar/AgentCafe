import pytest
from inspector import CheckResult, Severity, Verdict
from pydantic import ValidationError


def test_fail_requires_evidence() -> None:
    with pytest.raises(ValidationError):
        CheckResult(check_id="x", verdict=Verdict.FAIL, severity=Severity.HIGH, reason="r")


def test_insufficient_info_allowed_without_evidence() -> None:
    r = CheckResult(
        check_id="x", verdict=Verdict.INSUFFICIENT_INFO, severity=Severity.LOW, reason="r"
    )
    assert r.verdict == "insufficient_info"
