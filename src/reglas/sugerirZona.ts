import type { Zona } from './tipos.ts'

/**
 * Palabras que delatan qué trabaja un ejercicio, en inglés como los nombra MacroFactor y en español.
 * Manda la primera que coincide: "leg curl" es de pierna antes que "curl" de bíceps.
 * null es abdomen (sin zona); undefined es dudoso, y entonces se le pregunta a la persona.
 */
const PISTAS: [pista: RegExp, zona: Zona | null | undefined][] = [
  [/\b(wrist|finger|forearm|muneca|antebrazo)s?\b/, 'antebrazo'],
  [/\b(crunch(es)?|sit ?ups?|curl ups?|planks?|ab wheel|rollout|pallof|woodchop|russian twist|(leg|knee) raises?|plancha|abdominal(es)?|elevacion(es)? de (piernas?|rodillas?))\b/, null],
  [/\b(squats?|lunges?|step ?ups?|leg (press|curl|extension)s?|hamstrings?|calf|calves|hip thrusts?|glutes?|quads?|nordic|romanian|stiff leg(ged)?|rdl|(hip )?(ad|ab)duct(or|ion)s?)\b/, 'piernas'],
  [/\b(sentadillas?|zancadas?|desplantes?|piernas?|femoral(es)?|pantorrillas?|gemelos?|gluteos?|cuadriceps|rumano)\b/, 'piernas'],
  [/\b(deadlifts?|peso muerto|dips?|fondos|upright rows?|remo al menton|pull ?overs?|cleans?|snatch(es)?)\b/, undefined],
  [/\b(shrugs?|encogimientos?|trapecio)\b/, 'trapecio'],
  [/\b((shoulder|overhead|push|military|arnold) press|(lateral|front) raises?|delts?|reverse (fly|flyes|flies)|face pulls?|press (militar|de hombros?)|elevacion(es)? (lateral|frontal)(es)?)\b/, 'hombros'],
  [/\b(triceps|skull ?crushers?|push ?downs?|french press|press frances|close grip .*press)\b/, 'triceps'],
  [/\b(curls?|biceps)\b/, 'biceps'],
  [/\b(rows?|remo|pull ?downs?|pull ?ups?|chin ?ups?|lats?|jalon|dominadas?)\b/, 'espalda'],
  [/\b((bench|chest|floor) press|(incline|decline) .*press|chest|pecs?|fly|flyes|flies|crossovers?|push ?ups?|pecho|aperturas?|lagartijas?|press (de )?banca|press (inclinado|declinado))\b/, 'pecho'],
]

/** El músculo que parece trabajar un ejercicio, solo por su nombre. Es una propuesta: siempre la confirma la persona. */
export function sugerirZona(ejercicio: string): Zona | null | undefined {
  const nombre = ejercicio.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')
  return PISTAS.find(([pista]) => pista.test(nombre))?.[1]
}
