/** The shelf of the practice API. These books, and the people who wrote them, are made up. */
export interface Book {
  id: number;
  title: string;
  author: string;
  year: number;
  genre: string;
  pages: number;
  available: boolean;
}

export const BOOKS: readonly Book[] = [
  { id: 1, title: "The Last Tram to Kothapet", author: "Meera Vasan", year: 2019, genre: "mystery", pages: 312, available: true },
  { id: 2, title: "Salt, Rain and Other Clocks", author: "Dev Aranya", year: 2004, genre: "poetry", pages: 96, available: true },
  { id: 3, title: "How Bridges Sleep", author: "Tomas Lindqvist", year: 2015, genre: "science", pages: 268, available: false },
  { id: 4, title: "Seven Keys, No Door", author: "Meera Vasan", year: 2022, genre: "mystery", pages: 354, available: true },
  { id: 5, title: "A Short History of Lost Umbrellas", author: "Pip Okonjo", year: 1998, genre: "humour", pages: 184, available: true },
  { id: 6, title: "Kitchen Astronomy", author: "Farah Siddiq", year: 2011, genre: "science", pages: 220, available: true },
  { id: 7, title: "The Operator Never Hangs Up", author: "Ines Calder", year: 1967, genre: "mystery", pages: 240, available: true },
  { id: 8, title: "Letters to a Slow River", author: "Dev Aranya", year: 2009, genre: "poetry", pages: 112, available: false },
  { id: 9, title: "Monsoon Arithmetic", author: "Kavya Rao", year: 2020, genre: "science", pages: 304, available: true },
  { id: 10, title: "Nobody Reads the Manual", author: "Pip Okonjo", year: 2016, genre: "humour", pages: 176, available: true },
  { id: 11, title: "The Paper Lighthouse", author: "Ines Calder", year: 1971, genre: "adventure", pages: 288, available: true },
  { id: 12, title: "North of the Mango Line", author: "Kavya Rao", year: 2024, genre: "adventure", pages: 336, available: true },
];

export const GENRES = [...new Set(BOOKS.map((book) => book.genre))];

/** Printed on the page on purpose. They open nothing but the practice API. */
export const PRACTICE = {
  token: "practice-token",
  guestToken: "guest-token",
  user: "reader",
  password: "open-sesame",
  key: "practice-key",
} as const;
