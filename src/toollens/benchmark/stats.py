"""Pure-Python exact classification metrics and 95% Clopper-Pearson confidence intervals."""

from __future__ import annotations

import math
from dataclasses import dataclass

_EPS = 1e-15
_FPMIN = 1e-300
_MAX_ITER = 200


def _betacf(a: float, b: float, x: float) -> float:
    """Evaluate continued fraction for regularized incomplete beta I_x(a, b)."""
    qab = a + b
    qap = a + 1.0
    qam = a - 1.0
    c = 1.0
    d = 1.0 - qab * x / qap
    if abs(d) < _FPMIN:
        d = _FPMIN
    d = 1.0 / d
    h = d

    for m in range(1, _MAX_ITER + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < _FPMIN:
            d = _FPMIN
        c = 1.0 + aa / c
        if abs(c) < _FPMIN:
            c = _FPMIN
        d = 1.0 / d
        h *= d * c

        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < _FPMIN:
            d = _FPMIN
        c = 1.0 + aa / c
        if abs(c) < _FPMIN:
            c = _FPMIN
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < _EPS:
            break
    return h


def regularized_incomplete_beta(a: float, b: float, x: float) -> float:
    """Compute exact regularized incomplete beta function I_x(a, b) in pure Python."""
    if x <= 0.0:
        return 0.0
    if x >= 1.0:
        return 1.0
    bt = math.exp(
        math.lgamma(a + b)
        - math.lgamma(a)
        - math.lgamma(b)
        + a * math.log(x)
        + b * math.log(1.0 - x)
    )
    if x < (a + 1.0) / (a + b + 2.0):
        return bt * _betacf(a, b, x) / a
    return 1.0 - bt * _betacf(b, a, 1.0 - x) / b


def _beta_ppf(target: float, a: float, b: float) -> float:
    """Invert strictly monotonic I_x(a, b) = target via 64-step bisection."""
    if target <= 0.0:
        return 0.0
    if target >= 1.0:
        return 1.0
    lo, hi = 0.0, 1.0
    for _ in range(64):
        mid = 0.5 * (lo + hi)
        if regularized_incomplete_beta(a, b, mid) < target:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)


def clopper_pearson_ci(
    k: int,
    n: int,
    alpha: float = 0.05,
) -> tuple[float, float]:
    """Compute exact two-sided (1 - alpha) Clopper-Pearson binomial CI for k/n."""
    if n < 0 or k < 0 or k > n:
        raise ValueError(f"Invalid binomial parameters k={k}, n={n}")
    if not (0.0 < alpha < 1.0):
        raise ValueError(f"alpha must be in (0, 1), got {alpha}")
    if n == 0:
        return (0.0, 1.0)

    half_alpha = alpha / 2.0
    lower = 0.0 if k == 0 else _beta_ppf(half_alpha, float(k), float(n - k + 1))
    upper = 1.0 if k == n else _beta_ppf(1.0 - half_alpha, float(k + 1), float(n - k))
    return (lower, upper)


@dataclass(frozen=True, slots=True)
class ClassificationMetrics:
    """Confusion matrix, derived ratios, and exact 95% Clopper-Pearson CIs."""

    tp: int
    fp: int
    tn: int
    fn: int
    total: int
    precision: float
    recall: float
    f1: float
    fpr: float
    accuracy: float
    precision_ci: tuple[float, float]
    recall_ci: tuple[float, float]
    fpr_ci: tuple[float, float]
    accuracy_ci: tuple[float, float]


def compute_classification_metrics(
    tp: int,
    fp: int,
    tn: int,
    fn: int,
    *,
    alpha: float = 0.05,
) -> ClassificationMetrics:
    """Compute TP/FP/TN/FN, Precision, Recall, F1, FPR, and 95% Clopper-Pearson CIs."""
    total = tp + fp + tn + fn
    pred_pos = tp + fp
    actual_pos = tp + fn
    actual_neg = fp + tn

    precision = tp / pred_pos if pred_pos > 0 else 0.0
    recall = tp / actual_pos if actual_pos > 0 else 0.0
    f1 = (2.0 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    fpr = fp / actual_neg if actual_neg > 0 else 0.0
    accuracy = (tp + tn) / total if total > 0 else 0.0

    return ClassificationMetrics(
        tp=tp,
        fp=fp,
        tn=tn,
        fn=fn,
        total=total,
        precision=precision,
        recall=recall,
        f1=f1,
        fpr=fpr,
        accuracy=accuracy,
        precision_ci=clopper_pearson_ci(tp, pred_pos, alpha=alpha),
        recall_ci=clopper_pearson_ci(tp, actual_pos, alpha=alpha),
        fpr_ci=clopper_pearson_ci(fp, actual_neg, alpha=alpha),
        accuracy_ci=clopper_pearson_ci(tp + tn, total, alpha=alpha),
    )
