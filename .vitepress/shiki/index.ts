import type { ThemeRegistration } from 'shiki'

/**
 * Colours for one mode of the code theme
 */
type Palette = {
  /**
   * Plain code
   */
  readonly text: string

  /**
   * Comments
   */
  readonly comment: string

  /**
   * Keywords
   */
  readonly accent: string

  /**
   * Types and numbers
   */
  readonly soft: string

  /**
   * Strings
   */
  readonly string: string

  /**
   * Function names
   */
  readonly name: string

  /**
   * Brackets and operators
   */
  readonly punctuation: string

  /**
   * Background
   */
  readonly background: string
}

/**
 * Builds a code theme
 * @param id the theme name
 * @param type light or dark
 * @param palette its colours
 */
const themeOf = (
  id: string,
  type: 'light' | 'dark',
  palette: Palette,
): ThemeRegistration => ({
  name: id,
  type,
  colors: {
    'editor.background': palette.background,
    'editor.foreground': palette.text,
  },
  settings: [
    { settings: { foreground: palette.text } },
    {
      scope: [
        'comment',
        'punctuation.definition.comment',
        'comment.block.documentation',
      ],
      settings: { foreground: palette.comment, fontStyle: 'italic' },
    },
    {
      scope: [
        'keyword',
        'storage',
        'storage.type',
        'storage.modifier',
        'keyword.control',
        'keyword.operator.new',
        'variable.language.this',
      ],
      settings: { foreground: palette.accent },
    },
    {
      scope: ['string', 'string.quoted'],
      settings: { foreground: palette.string },
    },
    {
      scope: [
        'constant.numeric',
        'constant.language',
        'entity.name.type',
        'entity.name.class',
        'support.type',
        'entity.other.inherited-class',
        'support.class',
      ],
      settings: { foreground: palette.soft },
    },
    {
      scope: ['entity.name.function', 'support.function'],
      settings: { foreground: palette.name },
    },
    {
      scope: ['punctuation', 'meta.brace', 'keyword.operator'],
      settings: { foreground: palette.punctuation },
    },
    {
      scope: [
        'storage.type.class.jsdoc',
        'punctuation.definition.block.tag.jsdoc',
      ],
      settings: { foreground: palette.accent },
    },
  ],
})

/**
 * Dark mode, soft colours on black
 */
export const THEME_DARK: ThemeRegistration = themeOf('netify-dark', 'dark', {
  text: '#e4e4e7',
  comment: '#6b7280',
  accent: '#f47ba0',
  soft: '#6cb6ff',
  string: '#7fd49a',
  name: '#c8a2ff',
  punctuation: '#8b8b93',
  background: '#0a0a0a',
})

/**
 * Light mode, the same colours darkened for white
 */
export const THEME_LIGHT: ThemeRegistration = themeOf('netify-light', 'light', {
  text: '#27272a',
  comment: '#8b8b93',
  accent: '#c81e5b',
  soft: '#0b62c4',
  string: '#157a45',
  name: '#7a3fd1',
  punctuation: '#71717a',
  background: '#ffffff',
})
