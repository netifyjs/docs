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
 * Dark mode, white keywords over greys with faint warm names and cool strings
 */
export const THEME_DARK: ThemeRegistration = themeOf('netify-dark', 'dark', {
  text: '#d4d4d4',
  comment: '#737373',
  accent: '#ffffff',
  soft: '#f0d4b4',
  string: '#b4d9cf',
  name: '#f0d4b4',
  punctuation: '#8a8a8a',
  background: '#0a0a0a',
})

/**
 * Light mode, the same colours darkened for white
 */
export const THEME_LIGHT: ThemeRegistration = themeOf('netify-light', 'light', {
  text: '#3f3f46',
  comment: '#a1a1aa',
  accent: '#09090b',
  soft: '#9a5a1c',
  string: '#2f7a6d',
  name: '#9a5a1c',
  punctuation: '#8b8c94',
  background: '#ffffff',
})
