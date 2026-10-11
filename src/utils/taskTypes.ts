/** Small shared classification vocabulary; no provider capability or routing authority. */
export const JOB_TYPE_VERSION = 1 as const;
export const TASK_TYPES = [
  "general_chat",
  "research",
  "document_analysis",
  "coding",
  "artifact_build",
  "ui_design",
  "image_generation",
  "image_edit",
  "video_generation",
  "comparison",
  "multi_model_deliberation",
  "project_work",
  "navigation",
  "unknown",
] as const;
export type TaskType = (typeof TASK_TYPES)[number];
