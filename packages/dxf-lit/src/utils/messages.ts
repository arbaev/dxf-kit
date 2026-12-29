import {
  DEFAULT_MESSAGES as SHARED_MESSAGES,
  resolveMessages as resolveWith,
  type ViewerMessages,
} from "dxf-interaction";

/** The shared texts; two of them have always been different in dxf-lit. */
export const DEFAULT_MESSAGES: Readonly<ViewerMessages> = {
  ...SHARED_MESSAGES,
  dropFile: "Drop DXF file to load",
  notAvailable: "—",
};

/** Fill the gaps of a partial translation with the defaults of dxf-lit. */
export const resolveMessages = (messages?: Partial<ViewerMessages> | null): ViewerMessages =>
  resolveWith(messages, DEFAULT_MESSAGES);
