export type VaultThemeId =
  | 'default-dark'
  | 'default-light'
  | 'matrix'
  | 'neonwave'
  | 'verde'
  | 'azul'
  | 'nord'
  | 'dracula';

export interface VaultThemeDefinition {
  id: VaultThemeId;
  name: string;
  description: string;
  isDark: boolean;
  accentColor: string;
  accentInk: string;
  swatches: {
    canvas: string;
    sidebar: string;
    elevated: string;
    border: string;
    text: string;
    muted: string;
    accent: string;
  };
}

export const VAULT_THEMES: VaultThemeDefinition[] = [
  {
    id: 'default-dark',
    name: 'Obsidiana Oscuro',
    description: 'Gris grafito neutro de alto contraste para sesiones prolongadas.',
    isDark: true,
    accentColor: '#7C3AED',
    accentInk: '#FFFFFF',
    swatches: {
      canvas: '#111215',
      sidebar: '#141519',
      elevated: '#1E1F24',
      border: '#27272A',
      text: '#F4F4F5',
      muted: '#A1A1AA',
      accent: '#7C3AED',
    },
  },
  {
    id: 'default-light',
    name: 'Papel Claro',
    description: 'Lienzo claro editorial con tinta oscura y bordes suaves.',
    isDark: false,
    accentColor: '#2563EB',
    accentInk: '#FFFFFF',
    swatches: {
      canvas: '#FFFFFF',
      sidebar: '#F5F5F4',
      elevated: '#FAFAF9',
      border: '#E4E4E7',
      text: '#18181B',
      muted: '#71717A',
      accent: '#2563EB',
    },
  },
  {
    id: 'matrix',
    name: 'Matrix',
    description: 'Negro fósforo con tipografía verde terminal y retícula cibernética.',
    isDark: true,
    accentColor: '#22C55E',
    accentInk: '#052E16',
    swatches: {
      canvas: '#050A06',
      sidebar: '#08110A',
      elevated: '#0D1C10',
      border: '#173A1F',
      text: '#DCFCE7',
      muted: '#6EE7B7',
      accent: '#22C55E',
    },
  },
  {
    id: 'neonwave',
    name: 'Neonwave',
    description: 'Índigo nocturno con acentos magenta eléctrico y violeta synth.',
    isDark: true,
    accentColor: '#E879F9',
    accentInk: '#1F0626',
    swatches: {
      canvas: '#0D081B',
      sidebar: '#120B24',
      elevated: '#1B1136',
      border: '#342263',
      text: '#F5E8FF',
      muted: '#C084FC',
      accent: '#E879F9',
    },
  },
  {
    id: 'verde',
    name: 'Verde Bosque',
    description: 'Pizarra botánica profunda con matices salvia y esmeralda.',
    isDark: true,
    accentColor: '#10B981',
    accentInk: '#022C22',
    swatches: {
      canvas: '#091410',
      sidebar: '#0D1B15',
      elevated: '#13261E',
      border: '#1F3F32',
      text: '#E4F5EC',
      muted: '#86BFA3',
      accent: '#10B981',
    },
  },
  {
    id: 'azul',
    name: 'Azul Medianoche',
    description: 'Azul marino profundo con acentos cobalto y alta legibilidad.',
    isDark: true,
    accentColor: '#3B82F6',
    accentInk: '#FFFFFF',
    swatches: {
      canvas: '#071121',
      sidebar: '#0A162B',
      elevated: '#10213D',
      border: '#1D365E',
      text: '#E6F0FF',
      muted: '#93B4E8',
      accent: '#3B82F6',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    description: 'Paleta ártica Polar Night con acentos Frost azul glaciar.',
    isDark: true,
    accentColor: '#88C0D0',
    accentInk: '#1E242E',
    swatches: {
      canvas: '#2E3440',
      sidebar: '#272C36',
      elevated: '#3B4252',
      border: '#4C566A',
      text: '#ECEFF4',
      muted: '#B2BDCE',
      accent: '#88C0D0',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    description: 'Gris crepuscular clásico con acentos lavanda y contraste nítido.',
    isDark: true,
    accentColor: '#BD93F9',
    accentInk: '#1E1B2E',
    swatches: {
      canvas: '#282A36',
      sidebar: '#21222C',
      elevated: '#313442',
      border: '#44475A',
      text: '#F8F8F2',
      muted: '#AEB4D0',
      accent: '#BD93F9',
    },
  },
];

export function getVaultTheme(id: string | undefined): VaultThemeDefinition {
  return VAULT_THEMES.find((t) => t.id === id) ?? VAULT_THEMES[0];
}
