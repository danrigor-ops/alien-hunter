/** Shared colour language from the visual direction doc. */
export const PAL = {
  void: '#07061a',
  ink: '#0b0a1c',
  outline: '#070812',
  night: '#12102a',
  indigo: '#1a1838',
  indigoLight: '#26224d',
  steel: '#3b3f63',
  steelLight: '#6a7098',
  cyan: '#3ff0ff',
  cyanDim: '#1a8fa8',
  magenta: '#ff4fd8',
  magentaDim: '#9a2a8a',
  violet: '#8a5cff',
  amber: '#ffb03b',
  amberDim: '#b0641a',
  lime: '#9dff4a',
  limeDim: '#4fae2a',
  red: '#ff3b5c',
  white: '#f2f4ff',
  paper: '#c9d1e8',
};

export const HEX = (c: string): number => parseInt(c.replace('#', '').slice(0, 6), 16);
