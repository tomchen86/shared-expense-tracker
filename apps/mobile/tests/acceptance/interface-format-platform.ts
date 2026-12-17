// Load before the application or any helper can cache a formatter.
export {};
// One isolated Jest module registry, one constant set of platform capabilities.
// Construct real formatters in the wrong language so checking only the requested
// identifier, or returning that identifier after a failed probe, cannot pass.
// A Hong Kong number format is available even though the date format isn't.
const platform = {
  DateTimeFormat: Intl.DateTimeFormat,
  NumberFormat: Intl.NumberFormat,
  Collator: Intl.Collator,
};
{
  for (const kind of ['DateTimeFormat', 'NumberFormat', 'Collator'] as const) {
    const choose = (args: unknown[]) => {
      const [requested, options] = args;
      const tag = String(requested);
      if (kind === 'NumberFormat' && tag === 'zh-Hant-HK') return args;
      if (/^zh(?:-|$)/i.test(tag))
        return [kind === 'Collator' ? 'zh-Hans-CN' : 'ar-EG', options];
      if (/^en(?:-EG)?$/i.test(tag)) return ['ar-EG', options];
      return args;
    };
    const regional = (args: unknown[]) => {
      // A platform with an English regional format using a Buddhist
      // calendar. Use its actual era and year, not a preformatted string.
      if (kind === 'DateTimeFormat' && args[0] === 'en-TH') {
        const formatter = new platform.DateTimeFormat('en-AU', {
          calendar: 'buddhist',
          ...(args[1] as Intl.DateTimeFormatOptions | undefined),
        });
        const options = formatter.resolvedOptions.bind(formatter);
        return Object.assign(formatter, {
          resolvedOptions: () => ({ ...options(), locale: 'en-TH' }),
        });
      }
      return undefined;
    };
    Object.defineProperty(Intl, kind, {
      configurable: true,
      writable: true,
      value: new Proxy(platform[kind], {
        apply: (target, context, args) =>
          regional(args) ?? Reflect.apply(target, context, choose(args)),
        construct: (target, args) => {
          return regional(args) ?? Reflect.construct(target, choose(args));
        },
      }),
    });
  }
}
afterAll(() => {
  Object.assign(Intl, platform);
});
