import entries from '../data/train-category-guide.json';
export const guideEntries=entries;
export const guideGroups={passenger:'Osobní doprava',freight:'Nákladní',service:'Služební a soupravové'};
export const traction:Record<string,string>={E:'Elektrická lokomotiva',J:'Elektrická jednotka',S:'Dieselová lokomotiva',P:'Parní trakce'};

export function guideEntry(value:string|null|undefined){
 const code=value?.trim().toUpperCase().match(/^[A-Z]{3}(?=$|\s|-)/)?.[0];
 return entries.find(entry=>entry.code===code);
}
