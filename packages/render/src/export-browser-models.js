// `prepareModels` for a browser: a canvas reads the pictures on a model's surfaces.
import { decodeWithCanvas } from "./measure-pictures.js";
import { prepareModels as prepare } from "./models.js";

export const prepareModels = (presentation, options = {}) => prepare(presentation, { ...options, decode: options.decode ?? decodeWithCanvas });
