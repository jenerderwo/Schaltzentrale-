// Reine Rechnung: kein document, kein fetch, kein localStorage, Datum kommt von außen.
export const offeneHeute = ({ aufgaben = [], heute }) => aufgaben.filter(a => a.faellig && a.faellig.slice(0, 10) <= heute);
