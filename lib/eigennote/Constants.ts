/* Port of Eigennote's lib/constants/scientific.ts: the table the Scientific Constants drawer lists and the calculation dialog resolves by long name. Values are the frontend's rounded figures, not fresh CODATA lookups. */

export type ConstantCategory =
  | "universal"
  | "electromagnetic"
  | "atomic"
  | "thermodynamic"
  | "mathematical";

export type ScientificConstant = {
  /* The long name the calculator accepts: `speed_of_light`, `gas_constant`. */
  id: string;
  name: string;
  symbol: string;
  value: number;
  /* Empty for a dimensionless constant. */
  unit: string;
  category: ConstantCategory;
};

export const constantCategories: {
  id: ConstantCategory | "all";
  label: string;
}[] = [
  { id: "all", label: "All" },
  { id: "universal", label: "Universal" },
  { id: "electromagnetic", label: "Electromagnetic" },
  { id: "atomic", label: "Atomic & Nuclear" },
  { id: "thermodynamic", label: "Thermodynamic" },
  { id: "mathematical", label: "Mathematical" },
];

export const scientificConstants: ScientificConstant[] = [
  { id: "speed_of_light", name: "Speed of Light", symbol: "c", value: 2.998e8, unit: "m/s", category: "universal" },
  { id: "gravitational_constant", name: "Gravitational Constant", symbol: "G", value: 6.674e-11, unit: "N⋅m²/kg²", category: "universal" },
  { id: "planck_constant", name: "Planck Constant", symbol: "h", value: 6.626e-34, unit: "J⋅s", category: "universal" },
  { id: "reduced_planck", name: "Reduced Planck", symbol: "ħ", value: 1.055e-34, unit: "J⋅s", category: "universal" },
  { id: "standard_gravity", name: "Standard Gravity", symbol: "g", value: 9.807, unit: "m/s²", category: "universal" },
  { id: "elementary_charge", name: "Elementary Charge", symbol: "e", value: 1.602e-19, unit: "C", category: "electromagnetic" },
  { id: "vacuum_permittivity", name: "Vacuum Permittivity", symbol: "ε₀", value: 8.854e-12, unit: "F/m", category: "electromagnetic" },
  { id: "vacuum_permeability", name: "Vacuum Permeability", symbol: "μ₀", value: 1.257e-6, unit: "H/m", category: "electromagnetic" },
  { id: "coulomb_constant", name: "Coulomb Constant", symbol: "kₑ", value: 8.988e9, unit: "N⋅m²/C²", category: "electromagnetic" },
  { id: "faraday_constant", name: "Faraday Constant", symbol: "F", value: 96485, unit: "C/mol", category: "electromagnetic" },
  { id: "electron_mass", name: "Electron Mass", symbol: "mₑ", value: 9.109e-31, unit: "kg", category: "atomic" },
  { id: "proton_mass", name: "Proton Mass", symbol: "mₚ", value: 1.673e-27, unit: "kg", category: "atomic" },
  { id: "neutron_mass", name: "Neutron Mass", symbol: "mₙ", value: 1.675e-27, unit: "kg", category: "atomic" },
  { id: "atomic_mass_unit", name: "Atomic Mass Unit", symbol: "u", value: 1.661e-27, unit: "kg", category: "atomic" },
  { id: "avogadro_number", name: "Avogadro Number", symbol: "Nₐ", value: 6.022e23, unit: "mol⁻¹", category: "atomic" },
  { id: "rydberg_constant", name: "Rydberg Constant", symbol: "R∞", value: 1.097e7, unit: "m⁻¹", category: "atomic" },
  { id: "fine_structure", name: "Fine Structure", symbol: "α", value: 7.297e-3, unit: "", category: "atomic" },
  { id: "bohr_radius", name: "Bohr Radius", symbol: "a₀", value: 5.292e-11, unit: "m", category: "atomic" },
  { id: "boltzmann_constant", name: "Boltzmann Constant", symbol: "kB", value: 1.381e-23, unit: "J/K", category: "thermodynamic" },
  { id: "gas_constant", name: "Gas Constant", symbol: "R", value: 8.314, unit: "J/(mol⋅K)", category: "thermodynamic" },
  { id: "stefan_boltzmann", name: "Stefan-Boltzmann", symbol: "σ", value: 5.67e-8, unit: "W/(m²⋅K⁴)", category: "thermodynamic" },
  { id: "pi", name: "Pi", symbol: "π", value: Math.PI, unit: "", category: "mathematical" },
  { id: "euler_s_number", name: "Euler's Number", symbol: "e", value: Math.E, unit: "", category: "mathematical" },
  { id: "golden_ratio", name: "Golden Ratio", symbol: "φ", value: 1.6180339887, unit: "", category: "mathematical" },
];

/* Zero stays "0"; very large or very small values take four decimals of exponent form; everything else shows up to ten significant digits with the trailing zeros and point stripped. */
export function formatConstantValue(value: number): string {
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  if (magnitude >= 1e6 || magnitude < 1e-2) return value.toExponential(4);
  return value
    .toPrecision(10)
    .replace(/(\.\d*?[1-9])0+$/, "$1")
    .replace(/\.0*$/, "");
}

/* Case-insensitive substring over name, symbol, and unit, narrowed by category. */
export function filterConstants(
  query: string,
  category: ConstantCategory | "all",
): ScientificConstant[] {
  const term = query.trim().toLowerCase();
  return scientificConstants.filter((constant) => {
    if (category !== "all" && constant.category !== category) return false;
    if (!term) return true;
    return (
      constant.name.toLowerCase().includes(term) ||
      constant.symbol.toLowerCase().includes(term) ||
      constant.unit.toLowerCase().includes(term)
    );
  });
}
