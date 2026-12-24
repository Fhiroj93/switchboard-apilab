/** Everything you need to change to make this project your own is in this file. */
export const site = {
  name: "Switchboard",
  title: "Switchboard: place an API call and watch it connect",
  description: "A free API playground in your browser. Send requests, see what really happens and learn HTTP in six short lessons.",
  /** The address of the live site, used for link previews and the sitemap. */
  url: "https://switchboard-apilab.vercel.app",
  repo: "https://github.com/Fhiroj93/switchboard-apilab",
  author: {
    name: "Fhiroj Shaik",
    brand: "Learn with Fhiroj",
    github: "https://github.com/Fhiroj93",
    email: "fhirojshaik231@gmail.com",
    courses: "https://learn-with-fhiroj-courses.netlify.app/",
    youtube: "https://www.youtube.com/@lwf_123f",
    instagram: "https://www.instagram.com/learn.with.fhiroj/",
  },
} as const;

export const contactLinks = [
  { label: "GitHub", href: site.author.github },
  { label: "Email", href: `mailto:${site.author.email}` },
  { label: "Free AI courses", href: site.author.courses },
  { label: "YouTube", href: site.author.youtube },
  { label: "Instagram", href: site.author.instagram },
] as const;
