import type { CSSProperties, ForwardRefExoticComponent, RefAttributes } from "react";
import type { mountObjectStudio, StudioHandle } from "./object-studio.js";
import type { StudioKind } from "./studio-catalog.js";
import type { OpfEditor } from "./workspace.js";

interface StudioContainer {
  kind: StudioKind;
  className?: string;
  style?: CSSProperties;
  id?: string;
}

export interface OpfStudioPanelProps extends StudioContainer {
  /** A borrowed editor. Pass null while the host is mounting. */
  editor: OpfEditor | null | undefined;
}

type Options = Parameters<typeof mountObjectStudio>[2];
export interface OpfObjectStudioProps extends StudioContainer, Pick<Options,
  "fonts" | "catalogs" | "renderOptions" | "imageResolver" | "slideIndex" | "initialObject" |
  "readOnly" | "onChange" | "onSelection" | "onCursor" | "onReady" | "onError" | "beforeImport"
> {
  /** Starting documents. Defaults to the Studio gallery. Change key to replace a draft. */
  examples?: Options["examples"];
}

/** Follow the host's current selection. Unmounting leaves its history and document intact. */
export declare const OpfStudioPanel: ForwardRefExoticComponent<OpfStudioPanelProps & RefAttributes<StudioHandle>>;
/** Own a standalone editor. Changing kind starts a new one. Read-only state and callbacks follow rerenders. */
export declare const OpfObjectStudio: ForwardRefExoticComponent<OpfObjectStudioProps & RefAttributes<StudioHandle>>;
