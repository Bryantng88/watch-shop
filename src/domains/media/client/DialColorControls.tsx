"use client";
/* eslint-disable @next/next/no-img-element -- The preview displays exact server-rendered bytes. */
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  AdminButton,
  AdminDisclosureSummary,
} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {
  DEFAULT_DIAL_COLOR,
  type DialColorAdjustment,
} from "../shared/dial-color";
import styles from "./DialColorControls.module.css";
const percent = (value: number) =>
  Math.round(Math.max(0, Math.min(100, value)) * 10) / 10;
export function DialColorControls({
  value,
  onChange,
  disabled = false,
}: {
  value?: DialColorAdjustment;
  onChange: (value: DialColorAdjustment | undefined) => void;
  disabled?: boolean;
}) {
  const sliders = [
    ["x", "Tâm ngang", 0, 100],
    ["y", "Tâm dọc", 0, 100],
    ["width", "Rộng vùng dial", 2, 100],
    ["height", "Cao vùng dial", 2, 100],
    ["angle", "Góc vùng dial", -180, 180],
    ["strength", "Mức áp dụng", 0, 100],
    ["brightness", "Sáng/tối vùng xanh", -20, 20],
  ] as const;
  return (
    <details className={styles.controls}>
      <AdminDisclosureSummary>Màu dial · thử nghiệm</AdminDisclosureSummary>
      <label className={styles.enable}>
        <input
          type="checkbox"
          aria-label="Bật chỉnh màu dial"
          disabled={disabled}
          checked={Boolean(value)}
          onChange={(e) =>
            onChange(e.target.checked ? { ...DEFAULT_DIAL_COLOR } : undefined)
          }
        />
        Chỉnh riêng vùng mặt số
      </label>
      {value && (
        <>
          <p>
            Chỉ ảnh đang chỉnh. Bấm lên preview để đặt tâm, rồi chỉnh elip ôm
            sát dial. Kim, số và vùng ngoài elip được giữ riêng.
          </p>
          <label className={styles.color}>
            Màu tham chiếu
            <input
              type="color"
              aria-label="Màu tham chiếu dial"
              value={value.target}
              onChange={(e) => onChange({ ...value, target: e.target.value })}
            />
            <span>{value.target}</span>
          </label>
          {sliders.map(([key, label, min, max]) => (
            <label className={styles.range} key={key}>
              <span>
                {label}
                <output>
                  {Number(value[key].toFixed(1))}
                  {key === "angle" ? "°" : "%"}
                </output>
              </span>
              <input
                type="range"
                aria-label={label}
                min={min}
                max={max}
                step={
                  key === "x" ||
                  key === "y" ||
                  key === "width" ||
                  key === "height"
                    ? 0.1
                    : 1
                }
                value={value[key]}
                onChange={(e) =>
                  onChange({ ...value, [key]: Number(e.target.value) })
                }
              />
            </label>
          ))}
          <p>
            Crop/xoay/zoom thay đổi sẽ tắt màu dial để bạn chọn lại vùng. Màu
            tham chiếu điều chỉnh sắc độ và độ sáng; bóng đổ, phản chiếu vẫn phụ
            thuộc ảnh gốc.
          </p>
        </>
      )}
    </details>
  );
}
export function DialColorPreview({
  src,
  alt,
  value,
  onChange,
  disabled = false,
}: {
  src: string;
  alt: string;
  value: DialColorAdjustment;
  onChange: (value: DialColorAdjustment) => void;
  disabled?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null),
    image = useRef<HTMLImageElement>(null);
  const [bounds, setBounds] = useState({ x: 0, y: 0, width: 0, height: 0 }),
    [guides, setGuides] = useState(true);
  const measure = useCallback(() => {
    if (!root.current || !image.current) return;
    const a = root.current.getBoundingClientRect(),
      b = image.current.getBoundingClientRect();
    if (!image.current.naturalWidth || !image.current.naturalHeight) return;
    const scale = Math.min(
        b.width / image.current.naturalWidth,
        b.height / image.current.naturalHeight,
      ),
      width = image.current.naturalWidth * scale,
      height = image.current.naturalHeight * scale;
    setBounds({
      x: b.left - a.left + (b.width - width) / 2,
      y: b.top - a.top + (b.height - height) / 2,
      width,
      height,
    });
  }, []);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    if (root.current) observer.observe(root.current);
    if (image.current) observer.observe(image.current);
    measure();
    return () => observer.disconnect();
  }, [measure, src]);
  return (
    <div ref={root} className={styles.preview}>
      <img ref={image} src={src} alt={alt} onLoad={measure} />
      {guides && bounds.width > 0 && (
        <svg
          aria-label="Vùng mặt số đã chọn"
          className={styles.mask}
          style={{
            left: bounds.x,
            top: bounds.y,
            width: bounds.width,
            height: bounds.height,
            cursor: disabled ? "wait" : "crosshair",
          }}
          viewBox={`0 0 ${bounds.width} ${bounds.height}`}
          onPointerDown={(e) => {
            if (disabled) return;
            const b = e.currentTarget.getBoundingClientRect();
            onChange({
              ...value,
              x: percent(((e.clientX - b.left) / b.width) * 100),
              y: percent(((e.clientY - b.top) / b.height) * 100),
            });
          }}
        >
          <ellipse
            cx={(bounds.width * value.x) / 100}
            cy={(bounds.height * value.y) / 100}
            rx={(bounds.width * value.width) / 200}
            ry={(bounds.height * value.height) / 200}
            transform={`rotate(${value.angle} ${(bounds.width * value.x) / 100} ${(bounds.height * value.y) / 100})`}
            fill="none"
            stroke="#ffffff"
            strokeWidth={3}
          />
          <ellipse
            cx={(bounds.width * value.x) / 100}
            cy={(bounds.height * value.y) / 100}
            rx={(bounds.width * value.width) / 200}
            ry={(bounds.height * value.height) / 200}
            transform={`rotate(${value.angle} ${(bounds.width * value.x) / 100} ${(bounds.height * value.y) / 100})`}
            fill="none"
            stroke="#7c3aed"
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
        </svg>
      )}
      <div className={styles.guideButton}>
        <AdminButton
          variant="secondary"
          density="compact"
          onClick={() => setGuides((v) => !v)}
        >
          {guides ? "Ẩn vùng chọn" : "Hiện vùng chọn"}
        </AdminButton>
      </div>
    </div>
  );
}
