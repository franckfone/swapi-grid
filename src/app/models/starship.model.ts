export interface SwapiResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Starship {
  name: string;
  model: string;
  manufacturer: string;
  cost_in_credits: string;
  length: string;
  max_atmosphering_speed: string;
  crew: string;
  passengers: string;
  cargo_capacity: string;
  consumables: string;
  hyperdrive_rating: string;
  MGLT: string;
  starship_class: string;
  pilots: string[];
  films: string[];
  created: string;
  edited: string;
  url: string;
}

export interface StarshipRow extends Starship {
  id: number;
  /** Client-side editable field */
  status: string;
}

export interface ColumnDef {
  key: string;
  label: string;
  width: number;
  minWidth: number;
  resizable: boolean;
  sortable: boolean;
  editable: boolean;
  align: 'left' | 'right' | 'center';
  format?: (value: any) => string;
}
