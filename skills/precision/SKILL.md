# Precision loss

An order code can exceed the exact digit count that common spreadsheets keep as a number. For instance, 12345678901234567 must make the round trip as a 17-character string. A spreadsheet numeric save can leave 12345678901234500. Applying a text format afterward cannot restore missing digits.

In this exercise a numeric spreadsheet export with more than 15 digits is a HOLD, even if the rounded value is itself a valid order in the ledger. Request an original text export. Treat a scientific-notation rendering as a separate HOLD because the hidden precision is unknown. Keep the old rendering as evidence. A text source of known provenance with 17 digits remains eligible for an exact lookup.

Vietnamese handoff — Không đoán phần đuôi mã. Xin bản xuất dạng văn bản trước khi phần mềm bảng tính đổi kiểu.

Rule ID ORD-02. The 15-digit threshold is a conservative recovery rule for this spreadsheet workflow. It does not limit the order system’s text fields.
