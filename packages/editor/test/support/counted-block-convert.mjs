// DD-46: the editor's block-convert module with a call count on `blockConversionTargets`, swapped in for `./block-convert.js` by the Studio
// browser suite's bundle (`exactAliases`), so the suite can see that the Studio works out a block's conversion targets once per version.
import { blockConversionTargets as countedTargets } from '../../src/block-convert.js';

export * from '../../src/block-convert.js';
export function blockConversionTargets(...args) {
  globalThis.opfConversionTargetCalls = (globalThis.opfConversionTargetCalls ?? 0) + 1;
  return countedTargets(...args);
}
