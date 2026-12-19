type Fields = Readonly<Record<string, 'text' | 'count'>>;
type Inputs<F extends Fields> = {
  [K in keyof F]: F[K] extends 'count' ? number : string;
};

export function label(en: string, zh: string) {
  return { en, 'zh-Hant': zh };
}

export function phrase<const F extends Fields>(
  parameters: F,
  en: (data: Inputs<F>, locale?: string) => string,
  zh: (data: Inputs<F>, locale?: string) => string,
) {
  return { parameters, en, 'zh-Hant': zh };
}
