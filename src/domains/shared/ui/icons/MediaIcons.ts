/** Semantic media icons. Import these names rather than choosing a glyph per screen.
 * MediaProcessingIcon = Media workspace/content + gallery processing.
 * InlineImageIcon = selecting/replacing the single INLINE identity image.
 * Photography (Camera) and publishing (Send) are separate workflow actions.
 */
export {
  Images as MediaProcessingIcon,
  ImagePlus as InlineImageIcon,
} from "lucide-react";

export { Paperclip as WorkAttachmentIcon } from "lucide-react";

/** Add private work photos or documents; distinct from Media processing/INLINE. */
export {
  Image as WorkImageAttachmentIcon,
  FileText as WorkDocumentAttachmentIcon,
} from "lucide-react";
