import type { PersonalWorkItem } from "./personal-work.types";

/** Presentation only: preserve the stored title and never infer a watch count from text. */
export function workRowPresentation(item: Pick<PersonalWorkItem,"title"|"mediaWork"|"mediaWatchCount"|"workKind">) {
  const label=item.workKind?.label;
  const title=label&&item.title.toLocaleLowerCase().startsWith(label.toLocaleLowerCase())&&/^(?:\s*[·:–—-]|\s*$)/.test(item.title.slice(label.length))
    ? item.title.slice(label.length).replace(/^\s*[·:–—-]\s*/,"").trim()||item.title : item.title;
  const count=item.mediaWork&&item.mediaWatchCount ? item.mediaWatchCount : undefined;
  // Automatic daily titles contain only a date after the media prefix.
  const automatic=item.mediaWork&&/^Xử lý media(?:\s*[·:–—-]\s*(?:\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4}))?$/iu.test(item.title.trim());
  return {title:automatic?(count?`Xử lý ${count} đồng hồ`:item.title):title,
    kind:label==="Xử lý đơn hàng"?"Đơn hàng":label==="Xử lý media"?"Media":label,
    watchCount:count};
}

/** Batch work has no representative object. Preserve individual checklist thumbnails. */
export function workRowObject(item: Pick<PersonalWorkItem,"mediaWork"|"targets">) {
  return !item.mediaWork && item.targets.length === 1 ? item.targets[0] : undefined;
}
