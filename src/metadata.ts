import type { Language } from './data.ts'
import type { Profile } from './model.ts'

// Used by both the static HTML and in-page language switching.
export function pageUrls(siteUrl: string) {
  return { 'pt-BR': siteUrl, en: new URL('en/', siteUrl).href }
}

export function metadata(profile: Profile, language: Language) {
  const { siteUrl, name, first, last, role, intro, contact, company, skills } = profile
  const lang = language === 'en' ? 'en' : 'pt-BR'
  const urls = pageUrls(siteUrl)
  const url = urls[lang]
  const title = name + ' · ' + role
  const image = new URL('assets/site-icon.png', siteUrl).href
  const imageAlt = language === 'en' ? name + ' logo' : 'Logotipo de ' + name
  const tags = {
    description: intro,
    'og:type': 'profile',
    'og:site_name': name,
    'og:title': title,
    'og:description': intro,
    'og:url': url,
    'og:locale': language === 'en' ? 'en_US' : 'pt_BR',
    'og:locale:alternate': language === 'en' ? 'pt_BR' : 'en_US',
    'og:image': image,
    'og:image:type': 'image/png',
    'og:image:width': '512',
    'og:image:height': '512',
    'og:image:alt': imageAlt,
    'profile:first_name': first,
    ...(last && { 'profile:last_name': last }),
    'twitter:card': 'summary',
    'twitter:title': title,
    'twitter:description': intro,
    'twitter:image': image,
    'twitter:image:alt': imageAlt,
  }
  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': siteUrl + '#person',
    name,
    url,
    jobTitle: role,
    description: intro,
    sameAs: [contact.github, contact.linkedin],
    knowsAbout: skills,
    ...(company && { worksFor: { '@type': 'Organization', name: company } }),
  }
  return { lang, title, url, urls, tags, person }
}
