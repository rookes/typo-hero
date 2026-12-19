/** A mistake in how a rule, factor or pack is written. The message says how to fix it. */
export class DefinitionError extends Error {
  override name = "DefinitionError";
}
