// The lazy engines (diagram types, the PlantUML reader, OPF's families, the shape geometry) answer "not loaded yet" until their module has
// arrived, and what is made with that answer is drawn as loading. Each such answer is counted here, so the composition cache can tell a
// composition that waits for a module, which must be made again, from one that is complete.
let answers = 0;

/** Count one "not loaded yet" answer; gives back `undefined`, which is that answer. */
export const stillLoading = (): undefined => { answers++; return undefined; };
/** How many times an engine has answered "not loaded yet". */
export const stillLoadingAnswers = (): number => answers;
