# Record boundary

Decode UTF-8 strictly. Ignore a single file-opening byte order mark. The supplied interchange dialect uses commas, doubled quotes within quoted fields, and CRLF or LF row endings. Consecutive line breaks inside a quoted field stay inside that one field. Count logical records after parsing. Preserve Vietnamese accents, whitespace and embedded line breaks in the note.

A semicolon-delimited local export requires an explicit dialect. A single wide header in a spreadsheet can indicate the wrong import delimiter. Stop on a malformed quote or an unexpected header instead of silently shifting columns. Store the original bytes when the input can be retained safely. This demonstration only uses synthetic notes and writes JSON, so text resembling a spreadsheet formula never becomes an executable worksheet cell.

Vietnamese handoff — Chọn UTF-8 và dấu phẩy khi nhập. Kiểm lại số dòng dữ liệu sau khi tách cột, giữ nguyên chỗ xuống dòng trong ghi chú.

Rule ID CSV-01. The header order is row,order,amount,currency,ship_date,note.
