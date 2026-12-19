export type Language = 'pt' | 'en'
export type Localized = Record<Language, string>
export type Translate = (pt: string, en: string) => string

interface Position {
  role: Localized
  description: Localized
  about?: Localized
  start: string
  end: string | null
  tech: string[]
}

interface Project {
  id: string
  name: string
  kind: 'app' | 'library'
  icon?: string | null
  url?: string | null
  summary: Localized
  description: Localized
  tech: string[]
}

interface Certificate {
  title: Localized
  issuer: string
  issuedAt: string
  id?: string | null
}

export interface PortfolioData {
  siteUrl: string
  profile: {
    name: string
    focus: Localized
    intro: Localized
    introWithoutCompany: Localized
    about: Localized
  }
  contact: { email: string; github: string; linkedin: string }
  skills: Record<string, string[]>
  experience: { company: string; positions: Position[] }[]
  projects: Project[]
  certificates: Certificate[]
}
