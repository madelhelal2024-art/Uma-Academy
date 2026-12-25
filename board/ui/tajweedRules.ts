// Tajweed rules as Quran.com's colour-coded text names them, with the
// colours of its tajweed mushaf and a short explanation for the learner.
export type Rule = { color: string; ar: string; en: string; arText: string; enText: string };
export const RULES: Record<string, Rule> = {
  ham_wasl: { color: "#9ca3af", ar: "همزة الوصل", en: "Connecting hamza", arText: "تُنطق عند البدء بها، وتسقط في وصل الكلام.", enText: "Pronounced when starting with it; dropped when joined to what comes before." },
  slnt: { color: "#9ca3af", ar: "حرف لا يُنطق", en: "Silent letter", arText: "حرف مكتوب لا يُلفظ عند القراءة.", enText: "Written but not pronounced." },
  laam_shamsiyah: { color: "#9ca3af", ar: "اللام الشمسية", en: "Sun letter lām", arText: "لام «ال» لا تُنطق، ويُدغم ما بعدها فيشدَّد.", enText: "The lām of al- is not pronounced; the next letter is doubled." },
  madda_normal: { color: "#537fff", ar: "مد طبيعي", en: "Natural prolongation", arText: "يُمد بمقدار حركتين.", enText: "Prolonged for two counts." },
  madda_permissible: { color: "#4050ff", ar: "مد جائز", en: "Permissible prolongation", arText: "يجوز مده حركتين أو أربعًا أو ستًّا (كالمد العارض للسكون).", enText: "May be prolonged two, four or six counts (as with a pause)." },
  madda_necessary: { color: "#000ebc", ar: "مد لازم", en: "Necessary prolongation", arText: "يُمد ست حركات لزومًا.", enText: "Prolonged six counts, always." },
  madda_obligatory_mottasel: { color: "#2144c1", ar: "مد واجب متصل", en: "Obligatory prolongation (joined)", arText: "حرف المد وبعده همزة في الكلمة نفسها: يُمد أربع أو خمس حركات.", enText: "A long vowel followed by a hamza in the same word: four or five counts." },
  madda_obligatory_monfasel: { color: "#2144c1", ar: "مد جائز منفصل", en: "Separated prolongation", arText: "حرف المد في آخر كلمة والهمزة في أول التي تليها: يُمد أربع أو خمس حركات في رواية حفص من طريق الشاطبية.", enText: "A long vowel ending a word, a hamza starting the next: four or five counts (Hafs, Shatibiyyah)." },
  qalaqah: { color: "#dd0008", ar: "قلقلة", en: "Qalqalah (echo)", arText: "اضطراب الصوت عند النطق بأحد حروف «قطب جد» ساكنًا.", enText: "An echoing bounce on a still letter of ق ط ب ج د." },
  ikhafa: { color: "#9400a8", ar: "إخفاء", en: "Ikhfā’ (concealment)", arText: "النون الساكنة أو التنوين قبل أحد حروف الإخفاء الخمسة عشر: تُخفى مع غنة بمقدار حركتين.", enText: "Nūn sākinah or tanwīn before one of fifteen letters: hidden, with a nasal sound of two counts." },
  ikhafa_shafawi: { color: "#d500b7", ar: "إخفاء شفوي", en: "Labial concealment", arText: "الميم الساكنة قبل الباء: تُخفى مع غنة.", enText: "Mīm sākinah before bā’: hidden, with a nasal sound." },
  iqlab: { color: "#26bffd", ar: "إقلاب", en: "Iqlāb (conversion)", arText: "النون الساكنة أو التنوين قبل الباء: تُقلب ميمًا مخفاة مع غنة.", enText: "Nūn sākinah or tanwīn before bā’: turned into a hidden mīm, with a nasal sound." },
  idgham_ghunnah: { color: "#169777", ar: "إدغام بغنة", en: "Merging with nasal sound", arText: "النون الساكنة أو التنوين قبل حروف «ينمو»: تُدغم مع غنة.", enText: "Nūn sākinah or tanwīn before ي ن م و: merged, with a nasal sound." },
  idgham_wo_ghunnah: { color: "#169200", ar: "إدغام بلا غنة", en: "Merging without nasal sound", arText: "النون الساكنة أو التنوين قبل اللام أو الراء: تُدغم بلا غنة.", enText: "Nūn sākinah or tanwīn before ل or ر: merged, without a nasal sound." },
  idgham_shafawi: { color: "#58b800", ar: "إدغام شفوي", en: "Labial merging", arText: "الميم الساكنة قبل الميم: تُدغم مع غنة.", enText: "Mīm sākinah before mīm: merged, with a nasal sound." },
  idgham_mutajanisayn: { color: "#a1a1a1", ar: "إدغام متجانسين", en: "Merging of kindred letters", arText: "حرفان اتفقا مخرجًا واختلفا صفة: يُدغم الأول في الثاني.", enText: "Two letters from the same point of articulation: the first merges into the second." },
  idgham_mutaqaribayn: { color: "#a1a1a1", ar: "إدغام متقاربين", en: "Merging of close letters", arText: "حرفان تقاربا مخرجًا: يُدغم الأول في الثاني.", enText: "Two letters from close points of articulation: the first merges into the second." },
  ghunnah: { color: "#ce9a21", ar: "غنة", en: "Ghunnah (nasal sound)", arText: "النون والميم المشددتان: غنة بمقدار حركتين.", enText: "Doubled nūn or mīm: a nasal sound of two counts." },
};
