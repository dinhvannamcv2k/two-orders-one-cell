# Batch conservation

Classify every logical row exactly once as ACCEPT, HOLD or REJECT. An unresolved record must never enter a payable total. A malformed field takes precedence over an unresolved field on the same row. Keep all reasons so a reviewer can fix every issue together.

A ledger order can be posted once per batch. If multiple rows resolve to the same exact code, HOLD every otherwise acceptable copy, including the first. Keep any earlier REJECT. Distinct codes such as 00123 and 123 remain distinct. An unresolved collision has no resolved code and must not silently invalidate unrelated orders.

Total accepted rows in integer minor units per currency. Do not add USD cents to whole VND. Report the accepted, held and rejected counts alongside the input count. A reviewer must be able to trace each row ID back to its raw record and the rule IDs used to reach its disposition.

Vietnamese handoff — Đếm đủ ba nhóm trước khi cộng tiền. Tách riêng từng loại tiền và kiểm tra cả bản ghi xuất hiện đầu tiên nếu có đơn trùng.

Rule ID BAT-01. This exercise covers a single import batch and makes no assertion about earlier postings.
