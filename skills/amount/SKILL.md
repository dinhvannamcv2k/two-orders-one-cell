# Decimal contract

Read the currency and scale from the declared column contract. The example uses USD with two minor digits and VND with zero. The accepted range is nonnegative. A grouping separator, when used, follows one to three initial digits and then groups of exactly three. A decimal mark requires a nonempty fractional part of at most the currency scale. Do not erase punctuation before checking its position.

For vi-VN, 1.234,50 USD yields 123450 cents. For en-US, 1,234.50 USD yields the same amount. Keep digits as text until validation, then use integer arithmetic. A scale of zero rejects a fractional amount, including a trailing decimal zero. With no declared number format, HOLD a punctuated field even if one interpretation looks more likely. REJECT malformed grouping such as 1.23.4,50 under vi-VN. Never round an invalid input into an accepted amount.

Vietnamese handoff — Tệp dùng dấu nào để phân cách phần thập phân? Xin xác nhận theo cột, kể cả khi máy mở tệp dùng quy ước khác.

Rule ID AMT-01. The currency scale and the number format are separate inputs.
