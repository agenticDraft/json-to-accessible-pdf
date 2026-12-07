export interface Link { label: string; url: string }
export interface Person {
  name: string; headline: string; email: string; phone: string; location: string; links: Link[];
}
export interface SkillGroup { name: string; items: string[] }
export interface Position {
  title: string; company: string; location: string;
  start: string; end: string | null; bullets: string[]; stack: string[];
}
export interface Project { name: string; description: string; url?: string; stack: string[] }
export interface Education { degree: string; institution: string; start: string; end: string }
export interface Language { name: string; level: string }
export interface Resume {
  lang: string;
  person: Person;
  summary: string;
  skills: SkillGroup[];
  positions: Position[];
  projects?: Project[];
  education: Education[];
  languages: Language[];
}
