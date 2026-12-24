# Calendar ambiguity

Read the calendar day as written. A date-only field describes a business day without a time zone. The exercise permits four-digit year ISO dates or slash dates with a declared DMY or MDY order. Use the Gregorian leap-year rule. A year divisible by 100 is a leap year only when also divisible by 400. Reject impossible dates without carrying overflow into another month.

The raw value 04/05/2026 means 2026-05-04 under DMY and 2026-04-05 under MDY. HOLD slash dates when the order is absent. A numeric date serial also needs its date system and original formatting, so put it on HOLD. The date 29/02/2025 under DMY is a REJECT, while 29/02/2024 is valid.

Vietnamese handoff — Ngày giao 04/05 đang ghi ngày trước hay tháng trước? Dùng năm-tháng-ngày khi gửi lại.

Rule ID CAL-01. A known amount format does not establish the date order.
