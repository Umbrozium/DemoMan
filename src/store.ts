export type Path = string;
export type Label = string;
export type RconSourceMode = "manual" | "configFile";

export const DEFAULT_RCON_PORT = 27969;

export type StoreSchema = {
  demoDirs: Record<Path, Label>;
  rconPassword: string;
  rconPort: number;
  rconSourceMode: RconSourceMode;
  rconConfigPath: string;
  enableLocationOverlay: boolean;
  skipTrash: boolean;
  preferredPlayOption: "rcon" | "copyCommand";
};

const storeDefaults: {
  [k in keyof StoreSchema]: StoreSchema[k] | (() => StoreSchema[k]);
} = {
  demoDirs: {},
  rconPassword: () => btoa(Math.random().toString()).substring(10, 20),
  rconPort: DEFAULT_RCON_PORT,
  rconSourceMode: "manual",
  rconConfigPath: "",
  enableLocationOverlay: false,
  skipTrash: false,
  preferredPlayOption: "rcon",
};

export function storeDefault<K extends keyof StoreSchema>(
  key: K
): StoreSchema[K] {
  const defaultValue = storeDefaults[key];

  return typeof defaultValue === "function"
    ? defaultValue()
    : (defaultValue as StoreSchema[K]); // Is it possible to get rid of this cast?
}

function deserialize(storeValue: string | null) {
  if (storeValue !== null) {
    try {
      return JSON.parse(storeValue);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

const isObject = (value: unknown) => typeof value === "object";
const isString = (value: unknown) => typeof value === "string";
const isBool = (value: unknown) => typeof value === "boolean";
const isPort = (value: unknown) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 1 &&
  value <= 65535;

const storeValidators: {
  [k in keyof StoreSchema]: (value: StoreSchema[k]) => boolean;
} = {
  demoDirs: isObject,
  rconPassword: isString,
  rconPort: isPort,
  rconSourceMode: (value) => value === "manual" || value === "configFile",
  rconConfigPath: isString,
  enableLocationOverlay: isBool,
  skipTrash: isBool,
  preferredPlayOption: (value) => value === "rcon" || value === "copyCommand",
};

export function validateStoreValue<K extends keyof StoreSchema>(
  key: K,
  value: StoreSchema[K]
): boolean {
  return storeValidators[key](value);
}

export function getStoreValue<K extends keyof StoreSchema>(
  key: K
): StoreSchema[K] {
  return deserialize(window.localStorage.getItem(key)) ?? storeDefault(key);
}
