import { Workbook } from "exceljs";
let book: Workbook | null = null;
const worker = self as unknown as {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: unknown) => void;
};
worker.onmessage = async (
  event: MessageEvent<{
    id: number;
    type: "LOAD" | "PAGE";
    bytes?: ArrayBuffer;
    sheet?: number;
    offset?: number;
    columnOffset?: number;
  }>,
) => {
  const { id, type } = event.data;
  try {
    if (type === "LOAD") {
      book = new Workbook();
      await book.xlsx.load(event.data.bytes as never);
      if (!book.worksheets.length || book.worksheets.length > 100)
        throw Error("File có quá nhiều sheet để xem trên thiết bị này.");
      worker.postMessage({
        id,
        sheets: book.worksheets.map((sheet, index) => ({
          index,
          name: sheet.name,
          rows: sheet.actualRowCount ? sheet.rowCount : 0,
          columns: sheet.columnCount,
        })),
      });
      return;
    }
    const sheet = book?.worksheets[event.data.sheet || 0];
    if (!sheet) throw Error("Không tìm thấy sheet.");
    const offset = Math.max(0, event.data.offset || 0),
      columnOffset = Math.max(0, event.data.columnOffset || 0),
      columns = Math.min(Math.max(0, sheet.columnCount - columnOffset), 200),
      rows: string[][] = [];
    for (
      let row = offset + 1;
      row <= Math.min(offset + 100, sheet.rowCount);
      row++
    ) {
      const cells: string[] = [];
      for (
        let column = columnOffset + 1;
        column <= columnOffset + columns;
        column++
      ) {
        const cell = sheet.getCell(row, column),
          value = cell.value;
        const missing =
          value &&
          typeof value === "object" &&
          ("formula" in value || "sharedFormula" in value) &&
          (!("result" in value) || value.result == null);
        cells.push(
          missing
            ? "[Công thức chưa có kết quả đã lưu]"
            : String(cell.text || "").slice(0, 32767) +
                (String(cell.text || "").length > 32767
                  ? "… [Tải bản gốc để đọc đầy đủ ô này]"
                  : ""),
        );
      }
      rows.push(cells);
    }
    worker.postMessage({
      id,
      rows,
      columns,
      offset,
      total: sheet.rowCount,
      columnOffset,
      totalColumns: sheet.columnCount,
    });
  } catch {
    worker.postMessage({
      id,
      error:
        "Không đọc được bảng tính. File có thể có mật khẩu hoặc định dạng không được hỗ trợ.",
    });
  }
};
