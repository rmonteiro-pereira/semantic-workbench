import { addressesOfModel } from '../core/model-addresses';
import { isObject } from '../edit/source-text';

/** Pairs structured item locators with their source definitions. */
export function structuredItems(document: Record<string, unknown>) {
  return addressesOfModel(document, undefined, { omitUnaddressable: true }).flatMap(item => {
    const value = item.path.reduce<unknown>((parent, key) => {
      if (Array.isArray(parent) && typeof key === 'number') return parent[key];
      return isObject(parent) ? parent[key] : undefined;
    }, document);
    return isObject(value) ? [{ ...item, value }] : [];
  });
}
