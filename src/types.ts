export type ToolCategoryId = 'pdf' | 'image' | 'video' | 'write' | 'file';

export type ToolEngine =
  | 'pdf-merge'
  | 'pdf-split'
  | 'pdf-compress'
  | 'pdf-rotate'
  | 'pdf-delete'
  | 'pdf-organize'
  | 'pdf-watermark'
  | 'pdf-page-numbers'
  | 'pdf-edit'
  | 'pdf-to-image'
  | 'pdf-to-text'
  | 'pdf-to-word'
  | 'image-to-pdf'
  | 'text-to-pdf'
  | 'image-compress'
  | 'image-resize'
  | 'image-crop'
  | 'image-convert'
  | 'image-remove-bg'
  | 'image-cleanup'
  | 'image-upscale'
  | 'image-enhance'
  | 'image-filters'
  | 'image-blur'
  | 'image-flip-rotate'
  | 'image-watermark'
  | 'image-meme'
  | 'image-color-picker'
  | 'image-round'
  | 'image-base64'
  | 'image-ocr'
  | 'video-trim'
  | 'video-mute'
  | 'video-to-gif'
  | 'video-extract-audio'
  | 'video-speed'
  | 'video-thumbnail'
  | 'video-compress'
  | 'video-enhance'
  | 'audio-trim'
  | 'ai-write'
  | 'file-csv-json'
  | 'file-json-csv'
  | 'file-xml-json'
  | 'file-json-xml'
  | 'file-csv-excel'
  | 'file-split-csv'
  | 'file-json-format'
  | 'file-markdown-html'
  | 'file-html-markdown'
  | 'file-base64'
  | 'file-url-encode'
  | 'file-word-counter'
  | 'file-case-converter'
  | 'file-lorem-ipsum'
  | 'file-qr-code'
  | 'file-zip-create'
  | 'file-zip-extract'
  | 'file-diff-checker'
  | 'file-password-gen';

export interface ToolItem {
  id: string;
  name: string;
  shortName?: string;
  description: string;
  category: ToolCategoryId;
  engine: ToolEngine;
  popular?: boolean;
  popularOrder?: number;
  icon: string;
  pastelBg?: string;
  pastelText?: string;
  config?: {
    targetFormat?: 'jpeg' | 'png' | 'webp' | 'ico';
    sourceLabel?: string;
    promptPlaceholder?: string;
    promptLabel?: string;
    extraFieldLabel?: string;
    extraFieldPlaceholder?: string;
    defaultMode?: string;
  };
}

export interface CategoryMeta {
  id: ToolCategoryId;
  name: string;
  shortLabel: string;
  tagline: string;
  description: string;
  countLabel: string;
  featuredToolName: string;
  featuredToolId: string;
  gradientClass: string;
  accentHex: string;
  softBgClass: string;
  textClass: string;
  borderClass: string;
  buttonClass: string;
}

export interface SavedFileRecord {
  id: string;
  fileName: string;
  toolId: string;
  toolName: string;
  category: ToolCategoryId;
  sizeBytes: number;
  mimeType: string;
  createdAt: number;
  expiresAt: number;
  downloadUrl: string;
}

export type InfoPageId = 'privacy' | 'tos' | 'about' | 'blog';

export type AppView =
  | { type: 'home' }
  | { type: 'category'; categoryId: ToolCategoryId }
  | { type: 'tool'; toolId: string }
  | { type: 'info'; pageId: InfoPageId };
