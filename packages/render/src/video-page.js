// opf#1865: what runs in the browser that `toVideo` of `/video-node` starts: it records the plan it is given and hands the file back.
import { recordVideo } from "./video-recorder.js";

const send = (path, body) => fetch(path, { method: "POST", body });
try {
  const { plan, options, media } = await (await fetch("plan")).json();
  const { blob, ...facts } = await recordVideo(plan, {
    ...options, address: (name) => (media.includes(name) ? new URL(`media/${encodeURIComponent(name)}`, location.href).href : undefined),
    onProgress: (done) => { send("progress", JSON.stringify({ done })); }, onDiagnostic: (diagnostic) => { send("diagnostic", JSON.stringify(diagnostic)); },
  });
  await send("result", blob);
  await send("done", JSON.stringify(facts));
} catch (error) {
  await send("failed", JSON.stringify({ code: error?.code, message: String(error?.message ?? error) }));
}
