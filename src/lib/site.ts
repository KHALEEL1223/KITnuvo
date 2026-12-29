// The address people use to visit the site. It goes into the pages Google reads, the sitemap and share pictures.
//
//   ► Your own domain? Put it here, for example "https://www.example.com". Leave it empty to use the address Vercel gives the site.
const MY_ADDRESS = "https://kitnuvo-two.vercel.app";

const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE = (MY_ADDRESS || process.env.SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/+$/, "");

// The two buttons on the home page and in its footer. Leave one empty to hide it.
export const LINKEDIN = "https://www.linkedin.com/in/khaleel-ahmed-z";
/** The part before the @ and the part after it. Kept apart so that programs collecting addresses don't find it in the page. */
export const EMAIL: [string, string] = ["khaleel.official751", "gmail.com"];

// The About page. Change the words here; anything left empty ("") is not shown.
// A new sentence appears in English until it also gets a line in lang/more.txt.
export const ABOUT = {
  name: "Khaleel Ahmed Z",
  /** The letters on the sticker. */
  initials: "KA",
  /**
   * The picture. To change it, put a square one in the public folder and write its name here, for example "/me.jpg". Empty shows the letters.
   * A name with -640 in it also has a -320 and a -960 file beside it, so each screen loads the size it needs.
   */
  photo: "/khaleel-640.webp",
  /** The same picture as a JPG, for the preview shown when the About page is shared. */
  sharePhoto: "khaleel-share.jpg",
  study: "B.Tech in Artificial Intelligence and Data Science",
  years: "2025–2029",
  bio: "Hi, I'm Khaleel. I'm studying Artificial Intelligence and Data Science, and I build websites and apps along the way. Kitnuvo is one of them.",
  skills: ["Python", "SQL and MySQL", "HTML, CSS and JavaScript", "Power BI", "Basic machine learning", "Basic NLP", "Git and GitHub", "Figma"],
  profiles: [
    { name: "LinkedIn", url: LINKEDIN },
    { name: "GitHub", url: "https://github.com/KHALEEL1223" },
    { name: "LeetCode", url: "" },
    { name: "HackerRank", url: "" },
    { name: "Kaggle", url: "" },
    { name: "Portfolio", url: "" },
  ],
  /** `demo: true` says "Open the demo" instead of "Open the site". */
  projects: [
    { name: "Kitnuvo", what: "Everyday tools that run in your browser, even offline.", open: "/", code: "" },
    { name: "Kharcha", what: "An expense tracker that forecasts next month's spending.", open: "https://kharcha-sooty.vercel.app", code: "https://github.com/KHALEEL1223/KHARCHA" },
    { name: "LeafLens", what: "Spots crop diseases from a photo of a leaf, right in the browser.", open: "https://leaflens-psi.vercel.app", code: "https://github.com/KHALEEL1223/LeafLens" },
    { name: "LabLens", what: "Puts a blood test report into plain words, right in the browser. Not medical advice.", open: "https://lablens-vert.vercel.app", code: "https://github.com/KHALEEL1223/LabLens" },
    { name: "CampusLens", what: "Smart campus attendance with face recognition.", open: "https://campuslens-three.vercel.app", demo: true, code: "https://github.com/KHALEEL1223/CampusLens" },
    { name: "Resume Match AI", what: "Build a resume and see how well it matches a job.", open: "https://resume-match-ai-sage.vercel.app", code: "https://github.com/KHALEEL1223/resume-match-ai" },
  ] as { name: string; what: string; open: string; code: string; demo?: boolean }[],
};
