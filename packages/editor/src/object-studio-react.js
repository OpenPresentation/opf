import { createElement, forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

// Keep browser code out of server rendering. The first StrictMode effect can
// be disposed before the import settles, without opening a second editor.
function useStudio(props, ref, standalone) {
  const root = useRef(null);
  const latest = useRef(props);
  const [handle, setHandle] = useState(null);
  const [failure, setFailure] = useState(null);
  const { kind, editor } = props;
  useEffect(() => { latest.current = props; });
  useImperativeHandle(ref, () => handle, [handle]);
  useEffect(() => {
    if (!standalone && (!editor || editor.destroyed)) return;
    let disposed = false;
    let mounted;
    let unsubscribe;
    async function start() {
      const { mountStudioPanel, mountObjectStudio, contentStudios } = await import("./object-studio.js");
      if (disposed || editor?.destroyed) return;
      if (standalone) {
        const { studioExamples, studioKinds } = await import("./studio-catalog.js");
        if (disposed) return;
        if (!studioKinds.includes(kind)) throw Error("Unknown Studio.");
        const options = latest.current;
        mounted = mountObjectStudio(root.current, contentStudios[kind], {
          examples: options.examples ?? studioExamples(kind),
          fonts: options.fonts, catalogs: options.catalogs, renderOptions: options.renderOptions,
          imageResolver: options.imageResolver, slideIndex: options.slideIndex,
          initialObject: options.initialObject, readOnly: options.readOnly,
          beforeImport: () => latest.current.beforeImport?.(),
          onReady: detail => latest.current.onReady?.(detail),
          onChange: detail => latest.current.onChange?.(detail),
          onCursor: detail => latest.current.onCursor?.(detail),
          onSelection: detail => latest.current.onSelection?.(detail),
          onError: (error, detail) => latest.current.onError?.(error, detail),
        });
      } else {
        mounted = mountStudioPanel(root.current, editor, kind);
      }
      unsubscribe = mounted.editor.on("destroy", () => setHandle(null));
      setHandle(mounted);
    }
    start().catch(error => { if (!disposed) setFailure(error); });
    return () => {
      disposed = true;
      unsubscribe?.();
      mounted?.destroy();
      setHandle(null);
    };
  }, [standalone, editor, kind]);
  useEffect(() => {
    if (standalone && handle && !handle.editor.destroyed && handle.editor.readOnly !== !!props.readOnly) {
      handle.editor.setReadOnly(!!props.readOnly);
    }
  }, [standalone, handle, props.readOnly]);
  if (failure) throw failure;
  return root;
}

export const OpfStudioPanel = forwardRef(function OpfStudioPanel(props, ref) {
  const root = useStudio(props, ref, false);
  return createElement("div", { ref: root, id: props.id, className: props.className, style: props.style });
});

export const OpfObjectStudio = forwardRef(function OpfObjectStudio(props, ref) {
  const root = useStudio(props, ref, true);
  return createElement("div", {
    ref: root, id: props.id, className: ["opf-ui", props.className].filter(Boolean).join(" "),
    style: props.style, "data-opf-object-studio": props.kind,
  });
});
