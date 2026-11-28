"""Rounding and Indian-style number formatting."""

from decimal import ROUND_HALF_UP, Decimal


def to_rupees(value: float) -> int:
    """Round to the nearest whole rupee, halves going up (as banks print)."""
    return int(Decimal(str(value)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def format_inr(amount: int | float) -> str:
    """Format in the Indian digit grouping: 100000 -> '₹1,00,000'."""
    n = to_rupees(amount)
    sign = "-" if n < 0 else ""
    digits = str(abs(n))
    if len(digits) <= 3:
        grouped = digits
    else:
        head, tail = digits[:-3], digits[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        grouped = ",".join(parts) + "," + tail
    return f"{sign}₹{grouped}"


def in_words_short(amount: int | float) -> str:
    """Short lakh/crore form: 250000 -> '2.5 lakh', 12000000 -> '1.2 crore'."""
    n = to_rupees(amount)
    a = abs(n)
    sign = "-" if n < 0 else ""
    if a >= 1_00_00_000:
        value, unit = a / 1_00_00_000, "crore"
    elif a >= 1_00_000:
        value, unit = a / 1_00_000, "lakh"
    else:
        return format_inr(n)
    text = f"{value:.2f}".rstrip("0").rstrip(".")
    return f"{sign}₹{text} {unit}"
