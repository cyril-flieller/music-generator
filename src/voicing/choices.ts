export type Choices = Record<number, { key: string; index: number }>

export const forcedOf = (choices: Choices, keys: string[]) =>
  keys.map((key, i) => (choices[i]?.key === key ? choices[i].index : undefined))
