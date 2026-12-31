// The programs' and levels' names in Arabic, for emails the server writes.
const NAMES: Record<string, string> = {
  "Arabic Language": "اللغة العربية",
  "Holy Qur’an": "القرآن الكريم",
  "Arabic & Qur’an": "اللغة العربية والقرآن الكريم",
  "Islamic Studies": "الدراسات الإسلامية",
  "English Language": "اللغة الإنجليزية",
  Speaking: "التكلم",
  "Global Adults": "العالمي كبار",
  "Global Children": "العالمي أطفال",
  "Preparatory level": "المستوى التمهيدي",
};
export const arabic = (v: string) => NAMES[v] || v.replace(/^Level (\d+)$/, "المستوى $1");
