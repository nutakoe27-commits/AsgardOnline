// Both training exporters use native import maps, including the lazy 3D entry.
export const mapModules = [
  'three-core', 'three', 'map-mist', 'diorama-ground', 'diorama-grove',
  'hex-render', 'diorama-villages', 'diorama-companies', 'diorama-props', 'diorama-region',
  'midgard-projection', 'midgard-ink', 'midgard-scene', 'midgard-display', 'north-map', 'atlas-motion'
];

export const localImports = (source, prefix) => source
  .replace(/from\s*(['"])\.\/([\w-]+)\.mjs\1/g, "from '" + prefix + "/$2'")
  .replace(/import\((['"])\.\/([\w-]+)\.mjs\1\)/g, "import('" + prefix + "/$2')");
