/* The small data shapes every part of the app shares: a person, a page of a list, and how a list is asked for. */

export type Product = "thry" | "axya" | "texer" | "eigennote";

export type Person = { id: string; name: string; username: string; initials: string };

export type SortOrder = "asc" | "desc";

export type ListQuery<S extends string> = { limit: number; offset: number; sort: S; order: SortOrder; q: string | null };

export type Page<T> = { items: T[]; total: number; limit: number; offset: number; nextOffset: number | null };
