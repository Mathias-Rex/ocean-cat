import { ITEM_DEFINITIONS } from "../config/tuning.js";
import { TEXT } from "../i18n/index.js";

const byId = new Map(ITEM_DEFINITIONS.map((definition) => [definition.id, definition]));

export function itemDefinition(id) {
  const definition = byId.get(id);
  if (!definition) throw new Error(`Unknown trash item: ${id}`);
  return definition;
}

/**
 * Builds the runtime description of one placed piece of trash. A net's `contents` add their value to the
 * net but take no extra capacity and do not count as separate area trash (spec/szemet.md).
 */
export function createPickupDefinition({ itemId, contents = [] }) {
  const definition = itemDefinition(itemId);
  const text = TEXT.items[itemId];
  const contentsValue = contents.reduce((sum, id) => sum + itemDefinition(id).value, 0);
  return {
    ...definition,
    value: definition.value + contentsValue,
    contents: [...contents],
    name: contents.length ? TEXT.items.withContents(text.name, contents.length) : text.name,
    shortName: text.short,
  };
}
