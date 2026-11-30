"use client";
import { useEffect, useState } from "react";
/** Sandboxed document rendering: no script, external resources, forms or navigation. */
export default function WorkWordPreview({
  bytes,
  zoom,
}: {
  bytes: ArrayBuffer;
  zoom: number;
}) {
  const [html, setHtml] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void import("docx-preview")
      .then(async ({ renderAsync }) => {
        const content = document.createElement("div"),
          styles = document.createElement("div");
        await renderAsync(bytes, content, styles, {
          className: "work-docx",
          inWrapper: false,
          ignoreWidth: true,
          ignoreHeight: true,
          breakPages: true,
          useBase64URL: true,
          renderAltChunks: false,
        });
        content
          .querySelectorAll(
            "script,iframe,object,embed,link,meta,base,form,input,button,textarea,select",
          )
          .forEach((node) => node.remove());
        for (const element of content.querySelectorAll("*"))
          for (const attribute of [...element.attributes]) {
            if (
              attribute.name.startsWith("on") ||
              [
                "href",
                "srcdoc",
                "action",
                "formaction",
                "target",
                "contenteditable",
              ].includes(attribute.name) ||
              (attribute.name === "src" &&
                !attribute.value.startsWith("data:image/"))
            )
              element.removeAttribute(attribute.name);
          }
        const css = [...styles.querySelectorAll("style")]
          .map((style) => style.textContent || "")
          .join("\n");
        if (active)
          setHtml(
            `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>${content.innerHTML}`,
          );
      })
      .catch(() => {
        if (active)
          setError(
            "Không đọc được Word. File có thể có mật khẩu hoặc định dạng không được hỗ trợ.",
          );
      });
    return () => {
      active = false;
    };
  }, [bytes]);
  if (error)
    return (
      <p role="alert" className="p-4 text-sm text-rose-700">
        {error}
      </p>
    );
  if (!html)
    return (
      <p role="status" className="p-4 text-sm text-slate-500">
        Đang đọc Word…
      </p>
    );
  const policy =
    "default-src 'none'; script-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'";
  return (
    <iframe
      title="Nội dung Word chỉ đọc"
      sandbox=""
      className="min-h-0 w-full flex-1 border-0 bg-white"
      srcDoc={`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:12px;zoom:${zoom}%;font-family:Arial,sans-serif}section.work-docx{margin:0 auto 16px!important;max-width:960px;min-height:0!important;padding:16px!important;overflow:visible!important}section.work-docx>article{margin:0!important}img{max-width:100%}</style></head><body>${html}</body></html>`}
    />
  );
}
