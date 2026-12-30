// Todos los números del juego viven aquí. Ningún otro archivo los repite.
export const REGLAS = {
  /** Lunes en que empiezan a contar los datos. Lo anterior solo fija líneas base. */
  inicio: '2026-12-28',
  zonaHoraria: 'America/Mexico_City',
  /** Días de gym para cumplir la semana, de lunes a domingo. */
  metaDias: 5,
  /** Puntos con los que empiezan las formas 1 a 6. */
  umbralesForma: [0, 4, 10, 18, 29, 42],
  /** Intensidad de 0 a 1: base + días de la semana + semanas de racha. */
  aura: { base: 0.2, porDias: 0.25, porRacha: 0.55, rachaMaxima: 8 },
  /** Con más reps que estas no se estima el 1RM. */
  repsMaximas1RM: 15,
  /** Dos pesos que difieren esto o menos son el mismo: MacroFactor convierte libras. */
  toleranciaPesoKg: 0.1,
  /** Mejora del 1RM estimado que pide cada nivel de músculo, del 1 al 5. */
  mejorasPorNivel: [0.03, 0.07, 0.12, 0.18, 0.25],
  /** Días con cardio u otro deporte que pide cada nivel de piernas, del 1 al 5. */
  diasPorNivelPiernas: [8, 20, 40, 65, 95],
  /** Cuántos ejercicios, los que más mejoran, se promedian por zona. */
  ejerciciosPorZona: 3,
  /** Sesiones que fijan la base de músculo de un ejercicio. */
  sesionesParaBase: 3,
  /** Niveles que pueden restar, como máximo, las semanas incumplidas. */
  deudaMaxima: 5,
  /** MacroFactor solo exporta 4 semanas: se avisa antes de perder datos. */
  diasParaAvisarExport: 21,
  /** Hora de México del recordatorio diario, y desde cuál ya no se manda si GitHub se retrasó. */
  avisos: { hora: 7, horaLimite: 10 },
}

export type Reglas = typeof REGLAS
