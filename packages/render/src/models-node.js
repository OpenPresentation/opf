// `prepareModels` for Node: sharp (the optional peer PNG output uses too) reads the pictures on a model's surfaces.
import { decodeWithSharp } from "./measure-pictures-node.js";
import { prepareModels as prepare } from "./models.js";

export const prepareModels = (presentation, options = {}) => prepare(presentation, { ...options, decode: options.decode ?? decodeWithSharp });
