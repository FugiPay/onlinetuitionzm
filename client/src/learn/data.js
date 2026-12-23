// Learning Lab content: subjects, activities and study tips. Everything here runs in the browser.

export const SUBJECTS = [
  {
    slug: 'maths', name: 'Maths', emoji: '➗', tone: 'sky',
    match: /math|numeracy|arithmetic/i,
    blurb: 'Numbers, times tables, fractions and shapes. Practise with quick games, then join a live class to go further.',
  },
  {
    slug: 'english', name: 'English', emoji: '📖', tone: 'lilac',
    match: /english|literacy|reading|writing|language|phonics/i,
    blurb: 'Reading, spelling and new words. Listen, spell and unscramble your way to a bigger vocabulary.',
  },
  {
    slug: 'science', name: 'Science', emoji: '🔬', tone: 'coral',
    match: /science|biology|chemistry|physics|agric/i,
    blurb: 'Living things, materials and how the world works. Sort, test your ideas and find out why.',
  },
  {
    slug: 'social-studies', name: 'Social Studies', emoji: '🌍', tone: 'leaf',
    match: /social|geography|history|civic|zambia/i,
    blurb: 'Zambia, its people and places, and the wider world. How much do you know about home?',
  },
];

export const subjectBySlug = (slug) => SUBJECTS.find((s) => s.slug === slug);

export const ACTIVITIES = [
  { id: 'times-tables', subject: 'maths', title: 'Times-table sprint', emoji: '⚡', grades: 'Grades 2 to 7', about: 'Answer as many times-table questions as you can in 60 seconds.' },
  { id: 'fraction-pizza', subject: 'maths', title: 'Fraction pizza', emoji: '🍕', grades: 'Grades 3 to 6', about: 'Tap the slices to show the fraction. Can you make every pizza right?' },
  { id: 'spelling-bee', subject: 'english', title: 'Listen and spell', emoji: '🐝', grades: 'Grades 2 to 6', about: 'Hear a word, then spell it. Turn your sound on.' },
  { id: 'word-scramble', subject: 'english', title: 'Word scramble', emoji: '🔤', grades: 'Grades 2 to 7', about: 'Tap the letters in the right order to fix the mixed-up word.' },
  { id: 'sort-it', subject: 'science', title: 'Sort it out', emoji: '🧲', grades: 'Grades 3 to 7', about: 'Living or non-living? Magnetic or not? Solid, liquid or gas? Sort each thing into its group.' },
  { id: 'zambia-quiz', subject: 'social-studies', title: 'Know your Zambia', emoji: '🇿🇲', grades: 'Grades 3 to 7', about: 'Ten questions about Zambia: places, history and more.' },
];

export const activitiesFor = (slug) => ACTIVITIES.filter((a) => a.subject === slug);

export const TIPS = [
  { emoji: '⏱️', title: 'Little and often', text: 'Fifteen minutes of practice every day beats two hours once a week. Your brain remembers better with small, regular bites.', subject: 'maths' },
  { emoji: '🗣️', title: 'Teach it back', text: 'After a lesson, explain it to someone at home in your own words. If you can teach it, you really know it.' },
  { emoji: '✍️', title: 'Write it, say it', text: 'Learning new spellings? Look, say, cover, write, check. Then use the word in a sentence of your own.', subject: 'english' },
  { emoji: '💧', title: 'Water and sleep', text: 'A drink of water and a good night’s sleep help you concentrate. Tired brains make careless mistakes.' },
  { emoji: '❓', title: 'Ask “why?”', text: 'Scientists ask questions. When something surprises you, ask why it happened and how you could test it.', subject: 'science' },
  { emoji: '📝', title: 'Check your working', text: 'In maths, show each step. If an answer looks odd, go back one step at a time to find the slip.', subject: 'maths' },
  { emoji: '📚', title: 'Read every day', text: 'Read anything you enjoy: stories, comics, the news. Readers become better writers in every subject.', subject: 'english' },
  { emoji: '🎯', title: 'One thing at a time', text: 'Put the phone away and pick one task. Finish it, then take a short break as your reward.' },
  { emoji: '🗺️', title: 'Map it out', text: 'Draw a mind map: put the topic in the middle and branch out with everything you know about it.', subject: 'social-studies' },
  { emoji: '🌟', title: 'Mistakes are learning', text: 'Every wrong answer shows you what to practise next. Have another go, and you will get there.' },
];
