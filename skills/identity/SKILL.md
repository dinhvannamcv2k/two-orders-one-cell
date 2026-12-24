# Identifier collision

Treat a seller's order code as an opaque string. In the supplied ledger both 00123 and 123 exist. The source file distinguishes two orders worth USD 12.50 and USD 87.50. Both become 123 in an ordinary numeric cell. Neither the displayed number nor a chosen padding width can recover which one the merchant meant.

For an original text field, preserve every digit, including leading zeroes. Look up the exact string and require a unique match. When a prior spreadsheet save converted the field to a number, find every code with that numeric spelling. HOLD any collision, even if one candidate literally matches the displayed value. Ask for the source export with the order column imported as text. Never use a matching price alone to choose a customer or an order.

Vietnamese handoff — Hai mã 00123 và 123 là hai đơn riêng. Xin tệp xuất gốc có cột mã đơn ở dạng văn bản trước khi đối soát.

Rule ID ORD-01. The example ledger permits one to 24 ASCII digits, has variable-width codes and contains no real orders.
