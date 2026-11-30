"use client";
import { useEffect, useRef, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
type Sheet = { index: number; name: string; rows: number; columns: number };
type Page = {
  rows: string[][];
  columns: number;
  offset: number;
  total: number;
  columnOffset: number;
  totalColumns: number;
};
const columnName = (column: number) => {
  let name = "";
  for (let n = column + 1; n; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};
export default function WorkSpreadsheetPreview({
  bytes,
}: {
  bytes: ArrayBuffer;
}) {
  const ref = useRef<Worker | null>(null),
    request = useRef(0);
  const [sheets, setSheets] = useState<Sheet[]>([]),
    [sheet, setSheet] = useState(0),
    [offset, setOffset] = useState(0),
    [columnOffset, setColumnOffset] = useState(0),
    [page, setPage] = useState<Page | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const worker = new Worker(
        new URL("./work-spreadsheet.worker.ts", import.meta.url),
      ),
      id = ++request.current;
    ref.current = worker;
    worker.onmessage = (event) => {
      if (event.data.id !== request.current) return;
      if (event.data.error) {
        setError(event.data.error);
        return;
      }
      if (event.data.sheets) setSheets(event.data.sheets);
      else setPage(event.data);
    };
    worker.onerror = () =>
      setError("Không mở được bảng tính. Đóng và mở lại để thử lại.");
    worker.postMessage({ id, type: "LOAD", bytes });
    return () => {
      worker.terminate();
      ref.current = null;
    };
  }, [bytes]);
  useEffect(() => {
    if (!sheets.length || !ref.current) return;
    setPage(null);
    ref.current.postMessage({
      id: ++request.current,
      type: "PAGE",
      sheet,
      offset,
      columnOffset,
    });
  }, [sheets, sheet, offset, columnOffset]);
  if (error)
    return (
      <p role="alert" className="p-4 text-sm text-rose-700">
        {error}
      </p>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3 text-xs">
        <label className="flex min-w-0 items-center gap-2">
          Sheet
          <select
            aria-label="Sheet"
            className="min-h-10 min-w-0 max-w-64 rounded-lg border border-slate-200 px-2"
            value={sheet}
            onChange={(event) => {
              setSheet(Number(event.target.value));
              setOffset(0);
              setColumnOffset(0);
            }}
          >
            {sheets.map((item) => (
              <option key={item.index} value={item.index}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <span className="text-slate-500">
          Chỉ đọc · Công thức dùng kết quả đã lưu trong file
        </span>
      </div>
      {!page ? (
        <p role="status" className="p-4 text-sm text-slate-500">
          Đang đọc bảng tính…
        </p>
      ) : (
        <>
          <div
            className="min-h-0 flex-1 overflow-auto"
            tabIndex={0}
            role="region"
            aria-label="Nội dung bảng tính"
          >
            <table className="border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50">
                <tr>
                  <th className="border border-slate-200 px-3 py-2">#</th>
                  {Array.from({ length: page.columns }, (_, index) => (
                    <th
                      key={index}
                      className="min-w-28 border border-slate-200 px-3 py-2 text-left"
                    >
                      {columnName(page.columnOffset + index)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.rows.map((row, index) => (
                  <tr key={page.offset + index}>
                    <th className="sticky left-0 border border-slate-200 bg-slate-50 px-3 py-2 text-right font-normal text-slate-500">
                      {page.offset + index + 1}
                    </th>
                    {row.map((text, column) => (
                      <td
                        key={column}
                        className="max-w-96 whitespace-pre-wrap break-words border border-slate-200 px-3 py-2 align-top"
                      >
                        {text}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!page.rows.length && (
              <p className="p-4 text-sm text-slate-500">Sheet trống.</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-3 text-xs">
            <span>
              {page.total
                ? `${page.offset + 1}–${Math.min(page.offset + 100, page.total)} / ${page.total} dòng`
                : "0 dòng"}
              {page.totalColumns > 200
                ? ` · Cột ${columnName(page.columnOffset)}–${columnName(page.columnOffset + page.columns - 1)}`
                : ""}
            </span>
            <div className="flex flex-wrap gap-2">
              {page.totalColumns > 200 && (
                <>
                  <AdminButton
                    type="button"
                    density="compact"
                    disabled={!columnOffset}
                    onClick={() =>
                      setColumnOffset((value) => Math.max(0, value - 200))
                    }
                  >
                    Cột trước
                  </AdminButton>
                  <AdminButton
                    type="button"
                    density="compact"
                    disabled={columnOffset + 200 >= page.totalColumns}
                    onClick={() => setColumnOffset((value) => value + 200)}
                  >
                    Cột sau
                  </AdminButton>
                </>
              )}
              <AdminButton
                type="button"
                density="compact"
                disabled={!offset}
                onClick={() => setOffset((value) => Math.max(0, value - 100))}
              >
                Trước
              </AdminButton>
              <AdminButton
                type="button"
                density="compact"
                disabled={offset + 100 >= page.total}
                onClick={() => setOffset((value) => value + 100)}
              >
                Sau
              </AdminButton>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
