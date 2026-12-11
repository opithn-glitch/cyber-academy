/* بيانات التطبيق الثابتة: المواد، الألوان، الفيديوهات، وإعدادات المستودع. */
export const APP_VERSION = '1.0 · Web';
export const REPO_DEFAULTS = {
  owner: 'opithn-glitch',
  repo: '-',
  branch: 'main',
  token: ''
};
export const FOLDERS = {
  lectures: '',
  tools: 'Tools',
  memories: 'Student memories'
};
export const MODEL_DEFAULT = 'gemini-3.5-flash-lite';
export const MODEL_SUGGESTIONS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite'
];
export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

export const PALETTES = [
  { id: 'green', labelKey: 'settings.paletteGreen', swatch: '#55e6a5' },
  { id: 'blue', labelKey: 'settings.paletteBlue', swatch: '#5cc8ff' },
  { id: 'purple', labelKey: 'settings.palettePurple', swatch: '#c792ea' },
  { id: 'amber', labelKey: 'settings.paletteAmber', swatch: '#ffb86b' },
  { id: 'rose', labelKey: 'settings.paletteRose', swatch: '#ff8fa3' }
];

export const SUBJECTS = [
  { folder: 'Electrical principles', enName: 'Electrical Fundamentals', nameKey: 'subjects.electrical', color: '#ffc857', icon: 'i-bolt' },
  { folder: 'Information Systems', enName: 'Information Systems', nameKey: 'subjects.information', color: '#63b3ff', icon: 'i-database' },
  { folder: 'fee', enName: 'Drawing', nameKey: 'subjects.drawing', color: '#ffb86b', icon: 'i-pen' },
  { folder: 'mathematics', enName: 'Mathematics', nameKey: 'subjects.mathematics', color: '#55e6a5', icon: 'i-calculator' },
  { folder: 'programming', enName: 'Programming', nameKey: 'subjects.programming', color: '#c792ea', icon: 'i-file-code' },
  { folder: 'human righ', enName: 'Human Rights', nameKey: 'subjects.humanRights', color: '#63b3ff', icon: 'i-globe' }
];

export const VIDEO_CATEGORIES = [
  { id: 'all', labelKey: 'videos.all', icon: 'i-play' },
  { id: 'basics', labelKey: 'videos.basics', icon: 'i-shield' },
  { id: 'networking', labelKey: 'videos.networking', icon: 'i-globe' },
  { id: 'linux', labelKey: 'videos.linux', icon: 'i-file-code' },
  { id: 'python', labelKey: 'videos.python', icon: 'i-code' },
  { id: 'c', labelKey: 'videos.c', icon: 'i-code' },
  { id: 'hacking', labelKey: 'videos.hacking', icon: 'i-lock' },
  { id: 'web', labelKey: 'videos.web', icon: 'i-globe' },
  { id: 'malware', labelKey: 'videos.malware', icon: 'i-alert' },
  { id: 'reverse', labelKey: 'videos.reverse', icon: 'i-refresh' },
  { id: 'forensics', labelKey: 'videos.forensics', icon: 'i-search' },
  { id: 'crypto', labelKey: 'videos.crypto', icon: 'i-key' },
  { id: 'pentest', labelKey: 'videos.pentest', icon: 'i-tools' }
];

export const VIDEO_ITEMS = [
  { id: '9HOpanT0GRs', category: 'basics', title: "Harvard CS50's Intro to Cybersecurity – Full University Course", channel: 'freeCodeCamp.org and CS50', duration: '7:44:27', views: 901198, featured: true },
  { id: '_DVVNOGYtmU', category: 'basics', title: 'Cybersecurity for Beginners | Google Cybersecurity Certificate', channel: 'Grow with Google', duration: '1:14:33', views: 5379096, featured: true },
  { id: '7jSYXvOOD_M', category: 'basics', title: 'Cybersecurity for Beginners: How to Get Started in 2026', channel: 'Dinjik', duration: '17:07', views: 163627 },
  { id: 'ZowVp7DAdRc', category: 'basics', title: 'Cybersecurity Full Course 2027 [FREE] | Basics to Advanced Step by Step', channel: 'Simplilearn', duration: '7:34:15', views: 16193 },
  { id: 'lYvijnPI1Rg', category: 'networking', title: 'Networking For Cybersecurity | What you NEED to know', channel: 'Ryan John', duration: '10:40', views: 228741 },
  { id: 'OBqCYxhwR_o', category: 'networking', title: 'The Best Way To Learn Networking', channel: 'CyberFlow', duration: '6:46', views: 815222, featured: true },
  { id: '4hLax8DmQHY', category: 'networking', title: 'Networking for Hackers #1 | Introduction', channel: 'Bitten Tech', duration: '36:02', views: 103886 },
  { id: 'NIRXtMg-0z8', category: 'networking', title: 'Internet Networks & Network Security | Google Cybersecurity Certificate', channel: 'Grow with Google', duration: '1:09:05', views: 543526 },
  { id: 'MgKtdUh8cao', category: 'linux', title: "Complete Linux for Hackers – Beginner's Guide (2026)", channel: 'ACW360', duration: '2:55:54', views: 31843 },
  { id: 't52LdPDBk1U', category: 'linux', title: 'Linux for Hackers FULL COURSE 🔥 Beginner to Professional', channel: 'ACW360', duration: '11:52:22', views: 45545 },
  { id: 'IkuPKJmhTi4', category: 'linux', title: 'Linux for Cybersecurity + Ethical Hacking - FREE Course', channel: 'Carpa Security', duration: '1:17:54', views: 36720 },
  { id: '1hvVcEhcbLM', category: 'linux', title: 'Linux Essentials for Ethical Hackers - Full InfoSec Course', channel: 'freeCodeCamp.org', duration: '4:41:24', views: 593542, featured: true },
  { id: 'Fxh9X3-hO4Y', category: 'python', title: 'The Best Way to Learn Python (For Hacking)', channel: 'CyberFlow', duration: '8:06', views: 99879 },
  { id: 'XWuP5Yf5ILI', category: 'python', title: 'Python for Hackers FULL Course | Bug Bounty & Ethical Hacking', channel: 'Ryan John', duration: '10:51:30', views: 1046573 },
  { id: '4pe1fn3Gus0', category: 'python', title: 'Fundamentals of Python for Cybersecurity | Google Certificate', channel: 'Grow with Google', duration: '2:28:01', views: 295472, featured: true },
  { id: '-ZHcF06dyZw', category: 'python', title: 'JHT Course Launch! Python for Cybersecurity', channel: 'John Hammond', duration: '56:10', views: 25503 },
  { id: 'jNk8TYpyDrA', category: 'c', title: 'How to Learn C Language (For Hackers)', channel: 'CyberFlow', duration: '4:55', views: 185746 },
  { id: 'BLkYXb8fIEo', category: 'c', title: 'HACKERS use C Language for Hacking. Here WHY?', channel: 'Zilox', duration: '4:26', views: 227962 },
  { id: 'KDPctDykb6Y', category: 'c', title: 'Every Language For HACKING Explained in 3 minutes', channel: 'TECHNETIUM', duration: '3:26', views: 64854 },
  { id: 'jcY1BjgB0fE', category: 'c', title: 'How to learn C language (For Hackers)', channel: 'HackersArsenal', duration: '6:29', views: 23822 },
  { id: 'fNzpcB7ODxQ', category: 'hacking', title: 'Ethical Hacking in 12 Hours - Full Course - Learn to Hack!', channel: 'The Cyber Mentors', duration: '12:16:54', views: 6967407, featured: true },
  { id: 'ug8W0sFiVJo', category: 'hacking', title: 'Hands-On Cybersecurity and Ethical Hacking – Full Course', channel: 'freeCodeCamp.org', duration: '3:35:45', views: 668996 },
  { id: '3FNYvj2U0HM', category: 'hacking', title: 'Ethical Hacking in 15 Hours - 2023 Edition - Learn to Hack! (Part 1)', channel: 'The Cyber Mentors', duration: '7:14:30', views: 4151826 },
  { id: 'YJHe5FbxeXY', category: 'hacking', title: 'Ethical Hacking Full Course Beginner To Pro - 2026 Edition', channel: 'Defronix Academy', duration: '5:35:24', views: 63680 },
  { id: 'Mx-40QINjAM', category: 'web', title: 'CompTIA Security+ Full Course: Web Application Security', channel: 'Certify Breakfast', duration: '47:37', views: 5017 },
  { id: '-GfSbk_VqSk', category: 'web', title: 'Mastering Web Security', channel: 'Dmitriy Zhiganov', duration: '1:42:53', views: 34639 },
  { id: '-7OX58nHPb8', category: 'web', title: 'Web Application Security Fundamentals', channel: 'Embrace The Red', duration: '26:25', views: 33651, featured: true },
  { id: 's9_k43LUVhM', category: 'web', title: 'The Fun Way to Learn Web Security', channel: 'CyberFlow', duration: '8:10', views: 44974 },
  { id: 'qA0YcYMRWyI', category: 'malware', title: 'Malware Analysis In 5+ Hours - Full Course', channel: 'HuskyHacks', duration: '5:52:43', views: 290290, featured: true },
  { id: 'k5hm2Tv8VHc', category: 'malware', title: 'The Fun Way to Learn Malware Analysis (Step by Step)', channel: 'CyberFlow', duration: '8:02', views: 36001 },
  { id: 'u-ahOATO62U', category: 'reverse', title: 'The Fun Way To Learn Reverse Engineering', channel: 'CyberFlow', duration: '8:03', views: 330128 },
  { id: 'EfAVDb-0iCk', category: 'reverse', title: 'The Best Way To Learn Reverse Engineering', channel: 'CyberFlow', duration: '6:50', views: 154444 },
  { id: '8vk5z9VAaBQ', category: 'reverse', title: 'Every Level of Reverse Engineering Explained', channel: 'Low Level', duration: '24:31', views: 670221, featured: true },
  { id: 'DiEJJLDwgf4', category: 'reverse', title: 'How to Reverse Engineer ANYTHING (Full Guide)', channel: 'CyberFlow', duration: '9:58', views: 477551 },
  { id: 's01A-yqOby8', category: 'forensics', title: 'Free Short Course: Digital Forensics - Module 1', channel: 'ITMastersCSU', duration: '1:40:42', views: 26857 },
  { id: 'vD7uJ8aP0zA', category: 'forensics', title: 'Digital Forensics Full Course for Beginners in 4 Hours', channel: 'WsCube Cyber Security', duration: '4:11:08', views: 104269, featured: true },
  { id: 'SEzeyvqgHzc', category: 'forensics', title: 'Digital Forensics for Beginners | NetCom Learning', channel: 'NetCom Learning', duration: '2:25:39', views: 43830 },
  { id: 'jhXCTbFnK8o', category: 'crypto', title: 'Cryptography: Crash Course Computer Science #33', channel: 'CrashCourse', duration: '12:33', views: 1011993, featured: true },
  { id: 'C7vmouDOJYM', category: 'crypto', title: 'Cryptography Full Course | Cryptography and Network Security', channel: 'Simplilearn', duration: '2:15:01', views: 350794 },
  { id: 'hRDOmMEZtPo', category: 'crypto', title: 'MIT Lecture 10: Cryptography', channel: 'MIT OpenCourseWare', duration: '1:21:09', views: 16616 },
  { id: 'Kf9KjCKmDcU', category: 'crypto', title: 'What is cryptography? | Khan Academy', channel: 'Khan Academy', duration: '1:31', views: 912063 },
  { id: 'B7tTQ272OHE', category: 'pentest', title: 'Simple Penetration Testing Tutorial for Beginners!', channel: 'Loi Liang Yang', duration: '15:25', views: 1022693 },
  { id: 'LxPZmkyT9fc', category: 'pentest', title: 'Penetration Testing For Beginners | Phases of Pentesting', channel: 'edureka!', duration: '29:49', views: 18639 },
  { id: '3Kq1MIfTWCE', category: 'pentest', title: 'Full Ethical Hacking Course - Network Penetration Testing', channel: 'freeCodeCamp.org', duration: '14:51:14', views: 8026466, featured: true },
  { id: '2_lswM1S264', category: 'pentest', title: 'Ethical Hacking 101: Web App Penetration Testing', channel: 'freeCodeCamp.org', duration: '2:47:57', views: 2129761 }
];

export const AI_STYLES = [
  { id: 'balanced', labelKey: 'settings.styleBalanced', prompt: 'Use a balanced, educational tone with clear structure and enough context to understand the topic.' },
  { id: 'concise', labelKey: 'settings.styleConcise', prompt: 'Be direct and concise. Prefer short paragraphs and bullet points; avoid unnecessary repetition.' },
  { id: 'stepbystep', labelKey: 'settings.styleStepByStep', prompt: 'Explain in detailed, numbered steps, showing the reasoning and practical implementation.' },
  { id: 'friendly', labelKey: 'settings.styleFriendly', prompt: 'Use a friendly, encouraging and simple tone, suitable for a beginner.' }
];

export const AI_LENGTHS = [
  { id: 'short', labelKey: 'settings.lengthShort', maxTokens: 500 },
  { id: 'medium', labelKey: 'settings.lengthMedium', maxTokens: 1400 },
  { id: 'detailed', labelKey: 'settings.lengthDetailed', maxTokens: 3200 }
];

export const AI_LANGUAGES = [
  { id: 'arabic', labelKey: 'settings.languageArabic', prompt: 'Arabic' },
  { id: 'english', labelKey: 'settings.languageEnglish', prompt: 'English' },
  { id: 'auto', labelKey: 'settings.languageAuto', prompt: 'the same language as the user question' }
];

export const ANALYSIS_OPTIONS = [
  {
    id: 'summary',
    labelKey: 'analysis.optionSummary',
    icon: 'i-file-text',
    prompt: 'Create a structured summary of the content. Include the main ideas, important definitions, and a short list of exam-focused points.'
  },
  {
    id: 'detailed',
    labelKey: 'analysis.optionDetailed',
    icon: 'i-book',
    prompt: 'Explain the content in detail, section by section. Add clear explanations and examples where useful, and finish with a concise review checklist.'
  },
  {
    id: 'terms',
    labelKey: 'analysis.optionTerms',
    icon: 'i-search',
    prompt: 'Extract the key terms and concepts from the content. List each term with a short explanation and, when relevant, an example.'
  },
  {
    id: 'qa',
    labelKey: 'analysis.optionQa',
    icon: 'i-ai',
    prompt: 'Create a set of exam-style questions with answers based on the content. Cover the most important ideas and vary the difficulty.'
  },
  {
    id: 'quiz',
    labelKey: 'analysis.optionQuiz',
    icon: 'i-check-circle',
    prompt: 'Create a short quiz with 5-8 questions based on the content, with the correct answers at the end. Include a mix of multiple choice and short answer.'
  }
];

export const PDF_COLORS = [
  { id: 'red', hex: '#ff6b6b', labelKey: 'pdf.colorRed' },
  { id: 'blue', hex: '#63b3ff', labelKey: 'pdf.colorBlue' },
  { id: 'green', hex: '#55e6a5', labelKey: 'pdf.colorGreen' },
  { id: 'orange', hex: '#ffb86b', labelKey: 'pdf.colorOrange' },
  { id: 'purple', hex: '#c792ea', labelKey: 'pdf.colorPurple' },
  { id: 'black', hex: '#111318', labelKey: 'pdf.colorBlack' }
];

export const PDF_TEXT_SIZES = {
  small: 0.026,
  medium: 0.036,
  large: 0.05
};

export const PDF_STROKE_WIDTHS = {
  thin: 0.0028,
  medium: 0.0052,
  thick: 0.009
};

export const DEFAULT_SETTINGS = {
  language: 'ar',
  palette: 'green',
  apiKey: '',
  model: MODEL_DEFAULT,
  personality: '',
  style: 'balanced',
  length: 'medium',
  answerLanguage: 'arabic',
  assistantMode: 'study',
  repoOwner: REPO_DEFAULTS.owner,
  repoName: REPO_DEFAULTS.repo,
  branch: REPO_DEFAULTS.branch,
  githubToken: '',
  pdfTextSize: 'medium',
  pdfStrokeWidth: 'medium',
  pdfInkColor: '#ff6b6b',
  pdfHintSeen: false,
  assistantHintSeen: false
};

export const SOCIAL_LINKS = [
  { id: 'instagram', labelKey: 'settings.socialInstagram', icon: 'i-instagram', url: 'https://www.instagram.com/x2w2m' },
  { id: 'tiktok', labelKey: 'settings.socialTiktok', icon: 'i-tiktok', url: 'https://www.tiktok.com/@x2w2q' },
  { id: 'telegram', labelKey: 'settings.socialTelegram', icon: 'i-telegram', url: 'https://t.me/x2w2q' },
  { id: 'whatsapp', labelKey: 'settings.socialWhatsapp', icon: 'i-whatsapp', url: 'https://wa.me/x2w2m?s=t' }
];

export const GITHUB_PROFILE = 'https://github.com/opithn-glitch';

export const QUICK_PROMPTS = [
  { id: 'summary', labelKey: 'assistant.quickSummary', promptKey: 'assistant.quickSummaryPrompt', icon: 'i-file-text' },
  { id: 'explain', labelKey: 'assistant.quickExplain', promptKey: 'assistant.quickExplainPrompt', icon: 'i-ai' },
  { id: 'quiz', labelKey: 'assistant.quickQuiz', promptKey: 'assistant.quickQuizPrompt', icon: 'i-check-circle' }
];

export function videoThumb(id) {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
}

export function subjectByFolder(folder) {
  const target = String(folder || '').trim().toLowerCase();
  return SUBJECTS.find((s) => s.folder.toLowerCase() === target) || null;
}
