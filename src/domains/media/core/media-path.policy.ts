import { randomUUID } from "node:crypto";
import { normalizeKey } from "@/server/lib/storage-key";
import { mediaSourceRoot } from "./media-source-path";

function safeFilename(value: string) {
  const basename = value.replaceAll("\\", "/").split("/").pop() || "file";
  return basename
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}._() -]+/gu, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "") || "file";
}

/**
 * The only policy allowed to create canonical media keys.
 * Business state (segment, owner, role, lifecycle) intentionally does not
 * participate in the key, so changing business state never requires a NAS move.
 */
export class MediaPathPolicy {
  sourceRoot(input: {
    segment: "MEN" | "WOMEN" | "UNISEX";
    purpose: "inline" | "edit" | "cover";
  }) {
    return normalizeKey(mediaSourceRoot(input.segment, input.purpose));
  }

  workOriginal(mediaObjectId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(mediaObjectId)) throw new Error("Invalid work media identity");
    return `media/work/objects/${mediaObjectId}/original/image.webp`;
  }

  workDocumentOriginal(mediaObjectId: string, extension: "docx" | "xlsx" | "pdf") {
    if (!/^[0-9a-f-]{36}$/i.test(mediaObjectId) || !["docx", "xlsx", "pdf"].includes(extension)) throw new Error("Invalid work document identity");
    return `media/work/objects/${mediaObjectId}/original/document.${extension}`;
  }

  canonicalOriginal(input: { mediaObjectId?: string; filename: string }) {
    const mediaObjectId = input.mediaObjectId || randomUUID();
    return normalizeKey(
      `media/objects/${mediaObjectId}/original/${safeFilename(input.filename)}`,
    );
  }

  /** Canonical workspace for media owned by an editorial/social post. */
  postOriginal(input: {
    postId: string;
    mediaObjectId?: string;
    filename: string;
  }) {
    const mediaObjectId = input.mediaObjectId || randomUUID();
    return normalizeKey(
      `media/posts/${safeFilename(input.postId)}/objects/${mediaObjectId}/original/${safeFilename(input.filename)}`,
    );
  }

  postDerivative(input: {
    postId: string;
    mediaObjectId: string;
    variant: string;
    extension: string;
  }) {
    const variant = safeFilename(input.variant).replace(/\.[^.]+$/, "");
    const extension = input.extension.replace(/^\./, "").toLowerCase();
    return normalizeKey(
      `media/posts/${safeFilename(input.postId)}/objects/${input.mediaObjectId}/derivatives/${variant}.${extension}`,
    );
  }

  derivative(input: {
    mediaObjectId: string;
    variant: string;
    extension: string;
  }) {
    const variant = safeFilename(input.variant).replace(/\.[^.]+$/, "");
    const extension = input.extension.replace(/^\./, "").toLowerCase();
    return normalizeKey(
      `media/objects/${input.mediaObjectId}/derivatives/${variant}.${extension}`,
    );
  }

  exportPrefix(input: {
    segment: "MEN" | "WOMEN" | "UNISEX";
    productCode: string;
  }) {
    return normalizeKey(
      `exports/${input.segment.toLowerCase()}/${safeFilename(input.productCode)}`,
    );
  }

  isCanonical(key: string) {
    const normalized = normalizeKey(key);
    return (
      /^media\/objects\/[^/]+\/(original|derivatives)\//.test(normalized) ||
      /^media\/posts\/[^/]+\/objects\/[^/]+\/(original|derivatives)\//.test(normalized) ||
      /^media\/work\/objects\/[^/]+\/(original|derivatives)\//.test(normalized)
    );
  }

  isSource(key: string) {
    return /^media\/(men|women|unisex)\/(inline|edit|cover)\//.test(
      normalizeKey(key),
    );
  }
}

export const mediaPathPolicy = new MediaPathPolicy();
