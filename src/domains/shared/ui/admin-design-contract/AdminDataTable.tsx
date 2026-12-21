"use client";

import {
  Fragment,
  useEffect,
  useRef,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type TdHTMLAttributes,
} from "react";
import { AdminButton } from "./AdminButton";
import { ADMIN_UI_FOUNDATION as F } from "./admin-ui.foundation";
import styles from "./AdminDataTable.module.css";

export type AdminTableColumn = {
  key: string;
  label: ReactNode;
  width?: CSSProperties["width"];
  align?: "start" | "end" | "center";
  primary?: boolean;
  sticky?: boolean;
};
export type AdminDataColumn<T> = AdminTableColumn & {
  cell: (item: T, index: number) => ReactNode;
};
export type AdminTableSelection<T> = {
  selectedKeys: ReadonlySet<string>;
  onChange: (keys: Set<string>) => void;
  isDisabled?: (item: T) => boolean;
  label: (item: T) => string;
  pageLabel?: string;
};
const theme = {
  ...Object.fromEntries(
    Object.entries(F.colors).map(([key, value]) => ["--dt-" + key, value]),
  ),
  "--dt-font": F.fontFamily,
} as CSSProperties;

/** Native checkbox state is shared by page selection and legacy business row adapters. */
export function AdminSelectionCheckbox({
  checked,
  mixed = false,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      title={label}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      className={styles.checkbox}
    />
  );
}

type FrameProps = {
  label: string;
  columns: readonly AdminTableColumn[];
  rowCount: number;
  children: ReactNode;
  minWidth?: CSSProperties["minWidth"];
  mobile?: "scroll" | "stack";
  loading?: boolean;
  error?: ReactNode;
  onRetry?: () => void;
  empty?: ReactNode;
  footer?: ReactNode;
  selectionHeader?: ReactNode;
  density?: "normal" | "compact";
  testId?: string;
  rowDividers?: boolean;
};
/** Compound adapter for business rows with their own hooks. It owns all table geometry and states. */
export function AdminTableFrame({
  label,
  columns,
  rowCount,
  children,
  minWidth = 760,
  mobile = "scroll",
  loading,
  error,
  onRetry,
  empty = "Không có mục phù hợp.",
  footer,
  selectionHeader,
  density = "normal",
  testId,
  rowDividers = true,
}: FrameProps) {
  const span = columns.length + (selectionHeader ? 1 : 0);
  const sticky = columns.at(-1)?.sticky;
  return (
    <section
      aria-label={label}
      aria-busy={Boolean(loading)}
      className={styles.surface}
      style={theme}
      data-admin-data-table
      data-row-dividers={rowDividers}
      data-testid={testId}
    >
      <div className={styles.scroll}>
        <table
          aria-label={label}
          className={styles.table}
          style={{ minWidth }}
          data-mobile={mobile}
          data-density={density}
          data-sticky-last={sticky || undefined}
        >
          <colgroup>
            {selectionHeader && <col style={{ width: 40 }} />}
            {columns.map((column) => (
              <col key={column.key} style={{ width: column.width }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {selectionHeader && (
                <th scope="col" className={styles.selection}>
                  {selectionHeader}
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  data-align={column.align}
                  data-primary={column.primary || undefined}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {error ? (
              <tr>
                <td colSpan={span}>
                  <div role="alert" className={styles.state}>
                    {error}
                    {onRetry && (
                      <AdminButton
                        variant="secondary"
                        density="compact"
                        onClick={onRetry}
                      >
                        Thử lại
                      </AdminButton>
                    )}
                  </div>
                </td>
              </tr>
            ) : rowCount ? (
              children
            ) : (
              <tr>
                <td colSpan={span}>
                  <div role="status" className={styles.state}>
                    {loading ? "Đang tải…" : empty}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {footer}
    </section>
  );
}
export function AdminTableRow({
  selected,
  children,
  ...props
}: HTMLAttributes<HTMLTableRowElement> & { selected?: boolean }) {
  return (
    <tr {...props} data-selected={selected || undefined}>
      {children}
    </tr>
  );
}
export function AdminTableCell({
  label,
  align,
  primary,
  children,
  ...props
}: Omit<TdHTMLAttributes<HTMLTableCellElement>, "align"> & {
  label?: string;
  align?: "start" | "end" | "center";
  primary?: boolean;
}) {
  return (
    <td
      {...props}
      data-label={label}
      data-align={align}
      data-primary={primary || undefined}
    >
      {children}
    </td>
  );
}
export function AdminTableSelectionCell(
  props: Parameters<typeof AdminSelectionCheckbox>[0],
) {
  return (
    <td className={styles.selection}>
      <AdminSelectionCheckbox {...props} />
    </td>
  );
}

/** Domain owns values/actions; shared UI owns row identity, columns, selection and responsive layout. */
export function AdminDataTable<T>({
  items,
  rowKey,
  columns,
  selection,
  rowProps,
  renderExpandedRow,
  ...props
}: Omit<FrameProps, "children" | "rowCount" | "columns" | "selectionHeader"> & {
  items: readonly T[];
  rowKey: (item: T) => string;
  columns: readonly AdminDataColumn<T>[];
  selection?: AdminTableSelection<T>;
  rowProps?: (item: T) => HTMLAttributes<HTMLTableRowElement>;
  renderExpandedRow?: (item: T) => ReactNode;
}) {
  const eligible = selection
    ? items.filter((item) => !selection.isDisabled?.(item))
    : [];
  const selectedCount = selection
    ? eligible.filter((item) => selection.selectedKeys.has(rowKey(item))).length
    : 0;
  const change = (item: T, checked: boolean) => {
    if (!selection || props.loading || selection.isDisabled?.(item)) return;
    const next = new Set(selection.selectedKeys);
    if (checked) next.add(rowKey(item));
    else next.delete(rowKey(item));
    selection.onChange(next);
  };
  const selectPage = (checked: boolean) => {
    if (!selection || props.loading) return;
    const next = new Set(selection.selectedKeys);
    for (const item of eligible) {
      if (checked) next.add(rowKey(item));
      else next.delete(rowKey(item));
    }
    selection.onChange(next);
  };
  return (
    <AdminTableFrame
      {...props}
      columns={columns}
      rowCount={items.length}
      selectionHeader={
        selection && (
          <AdminSelectionCheckbox
            checked={eligible.length > 0 && selectedCount === eligible.length}
            mixed={selectedCount > 0 && selectedCount < eligible.length}
            disabled={!eligible.length || props.loading}
            label={selection.pageLabel || "Chọn các mục trên trang"}
            onChange={selectPage}
          />
        )
      }
    >
      {items.map((item, index) => {
        const expanded = renderExpandedRow?.(item);
        return (
          <Fragment key={rowKey(item)}>
            <AdminTableRow
              {...rowProps?.(item)}
              selected={selection?.selectedKeys.has(rowKey(item))}
            >
              {selection && (
                <AdminTableSelectionCell
                  checked={selection.selectedKeys.has(rowKey(item))}
                  disabled={props.loading || selection.isDisabled?.(item)}
                  label={selection.label(item)}
                  onChange={(checked) => change(item, checked)}
                />
              )}
              {columns.map((column) => (
                <AdminTableCell
                  key={column.key}
                  label={
                    typeof column.label === "string" ? column.label : undefined
                  }
                  primary={column.primary}
                  align={column.align}
                >
                  {column.cell(item, index)}
                </AdminTableCell>
              ))}
            </AdminTableRow>
            {expanded != null && expanded !== false && (
              <tr data-expanded>
                <td colSpan={columns.length + (selection ? 1 : 0)}>
                  {expanded}
                </td>
              </tr>
            )}
          </Fragment>
        );
      })}
    </AdminTableFrame>
  );
}
