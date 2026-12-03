// Mensajes empáticos, motivadores y de felicitación para los resultados del examen estudiantil (enfoque DUA / PIAR).
// Nunca utiliza términos punitivos o desmotivadores como "perdido", "perdida" o "reprobado".

export const PASSING_SCORE_THRESHOLD = 60;

const MASTERED_TITLES = [
  '¡Felicitaciones{name}, puntaje perfecto!',
  '¡Felicitaciones{name}, lo dominaste al 100%!',
  '¡Felicitaciones{name}, misión cumplida con excelencia!'
];

const MASTERED_FRESH_PHRASES = [
  '¡La sacaste del estadio! Tu concentración y esfuerzo brillaron en cada respuesta.',
  '¡Nivel legendario desbloqueado! Demostraste que manejas este tema con total seguridad.',
  '¡Imparable! Cada minuto que dedicaste a repasar te trajo directo a este 100%.',
  '¡Qué golazo académico! Tu dedicación hizo toda la diferencia hoy.'
];

const PASSED_TITLES = [
  '¡Felicitaciones{name}, lo lograste!',
  '¡Felicitaciones{name}, superaste el reto!',
  '¡Felicitaciones{name}, gran resultado!'
];

const PASSED_FRESH_PHRASES = [
  '¡Qué buen ritmo traes! Superaste el examen y cada vez tienes este tema más claro.',
  '¡Buenísima energía! Tu constancia está dando frutos y se nota en tu avance.',
  '¡Paso firme y seguro! Celebramos este logro en tu camino de aprendizaje.',
  '¡Vas con toda! Ya tienes las ideas clave en tus manos y sigues subiendo de nivel.'
];

const RETRY_TITLES = [
  '¡Buen esfuerzo{name}! Sigamos practicando',
  '¡Vas en camino{name}! Cada intento suma',
  '¡Ánimo{name}! Estás más cerca de lograrlo'
];

const RETRY_MOTIVATION_PHRASES = [
  'Equivocarse también es parte de aprender. Revisa las pistas paso a paso y vuelve a intentarlo: ¡tú puedes!',
  'Ya diste un gran paso al intentarlo. Dale un vistazo a las láminas de apoyo y ve por tu siguiente oportunidad.',
  'Nadie domina todo a la primera. Tómate un respiro, mira los consejos de refuerzo e inténtalo de nuevo con confianza.',
  'Estás calentando motores. Con un pequeño repaso de las pistas, el próximo intento será tuyo.'
];

const NO_ATTEMPTS_LEFT_MOTIVATION_PHRASES = [
  'Completaste tus intentos con mucha valentía. Cada práctica fortalece tu aprendizaje y tu profesor te acompañará en el siguiente paso.',
  'Tu esfuerzo cuenta muchísimo. Ya sumaste experiencia con este tema y tu profesor podrá revisar contigo cómo seguir avanzando.'
];

function computeSeedIndex(seed, length) {
  if (!length) return 0;
  const text = String(seed || '0');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash % length;
}

function formatFirstName(rawName) {
  const clean = String(rawName || '').trim().split(/\s+/)[0] || '';
  return clean ? `, ${clean}` : '';
}

/**
 * Construye el mensaje empático y motivador para el resultado de un intento del examen.
 *
 * @param {object} params
 * @param {number} params.percentage - Porcentaje obtenido (0..100)
 * @param {number} params.score - Cantidad de aciertos
 * @param {number} params.totalQuestions - Total de preguntas
 * @param {number} params.attemptNumber - Número del intento actual
 * @param {number} params.remainingAttempts - Intentos restantes disponibles
 * @param {number} params.maxAttempts - Máximo de intentos permitidos
 * @param {string} [params.studentFirstName] - Primer nombre del estudiante
 * @param {string} [params.seed] - Semilla determinista para variar frases sin parpadeo
 */
export function buildStudentQuizFeedback({
  percentage = 0,
  score = 0,
  totalQuestions = 1,
  attemptNumber = 1,
  remainingAttempts = 0,
  maxAttempts = 3,
  studentFirstName = '',
  seed = ''
} = {}) {
  const safePct = Math.max(0, Math.min(100, Math.round(Number(percentage) || 0)));
  const safeScore = Math.max(0, Number(score) || 0);
  const safeTotal = Math.max(1, Number(totalQuestions) || 1);
  const safeRemaining = Math.max(0, Number(remainingAttempts) || 0);
  const safeMax = Math.max(1, Number(maxAttempts) || 3);
  const safeAttempt = Math.max(1, Number(attemptNumber) || 1);
  const nameToken = formatFirstName(studentFirstName);
  const phraseSeed = `${seed || 'quiz'}-${safeAttempt}-${safePct}`;

  const isMastered = safePct === 100;
  const isPassed = safePct >= PASSING_SCORE_THRESHOLD;
  const canRetry = safeRemaining > 0 && !isMastered;

  if (isMastered) {
    const title = MASTERED_TITLES[computeSeedIndex(`${phraseSeed}-t`, MASTERED_TITLES.length)].replace(
      '{name}',
      nameToken
    );
    const freshPhrase =
      MASTERED_FRESH_PHRASES[computeSeedIndex(`${phraseSeed}-p`, MASTERED_FRESH_PHRASES.length)];
    const actionNote =
      'Completaste todas las preguntas correctamente. Tu profesor ya puede ver tu logro.';

    return {
      outcome: 'mastered',
      passed: true,
      tier: 'tier-mastered',
      badgeLabel: '¡Logro completado!',
      icon: 'emoji_events',
      title,
      freshPhrase,
      actionNote,
      scoreLine: `${safePct}% · ${safeScore} de ${safeTotal} aciertos`,
      speechParts: [
        title,
        freshPhrase,
        `En tu intento número ${safeAttempt}, obtuviste ${safePct} por ciento, con ${safeScore} de ${safeTotal} aciertos.`,
        actionNote
      ]
    };
  }

  if (isPassed) {
    const title = PASSED_TITLES[computeSeedIndex(`${phraseSeed}-t`, PASSED_TITLES.length)].replace(
      '{name}',
      nameToken
    );
    const freshPhrase =
      PASSED_FRESH_PHRASES[computeSeedIndex(`${phraseSeed}-p`, PASSED_FRESH_PHRASES.length)];
    const actionNote = canRetry
      ? `Si quieres ir por el 100%, aún te ${safeRemaining === 1 ? 'queda 1 intento' : `quedan ${safeRemaining} intentos`} disponibles.`
      : `Completaste tus ${safeMax} intentos con un gran resultado. Tu profesor ya recibió tu avance.`;

    return {
      outcome: 'passed',
      passed: true,
      tier: 'tier-good',
      badgeLabel: '¡Examen superado!',
      icon: 'celebration',
      title,
      freshPhrase,
      actionNote,
      scoreLine: `${safePct}% · ${safeScore} de ${safeTotal} aciertos`,
      speechParts: [
        title,
        freshPhrase,
        `En tu intento número ${safeAttempt}, obtuviste ${safePct} por ciento, con ${safeScore} de ${safeTotal} aciertos.`,
        actionNote
      ]
    };
  }

  const title = RETRY_TITLES[computeSeedIndex(`${phraseSeed}-t`, RETRY_TITLES.length)].replace(
    '{name}',
    nameToken
  );
  const freshPhrase = canRetry
    ? RETRY_MOTIVATION_PHRASES[
        computeSeedIndex(`${phraseSeed}-p`, RETRY_MOTIVATION_PHRASES.length)
      ]
    : NO_ATTEMPTS_LEFT_MOTIVATION_PHRASES[
        computeSeedIndex(`${phraseSeed}-n`, NO_ATTEMPTS_LEFT_MOTIVATION_PHRASES.length)
      ];
  const actionNote = canRetry
    ? `Te ${safeRemaining === 1 ? 'queda 1 intento' : `quedan ${safeRemaining} intentos`} para volver a intentarlo. Revisa las pistas paso a paso y verás cómo mejoras.`
    : `Ya realizaste los ${safeMax} intentos disponibles. Tu profesor recibió tu avance para seguir apoyándote.`;

  return {
    outcome: 'retry',
    passed: false,
    tier: 'tier-grow',
    badgeLabel: 'En progreso · ¡Tú puedes!',
    icon: 'trending_up',
    title,
    freshPhrase,
    actionNote,
    scoreLine: `${safePct}% · ${safeScore} de ${safeTotal} aciertos`,
    speechParts: [
      title,
      freshPhrase,
      `En tu intento número ${safeAttempt}, lograste ${safePct} por ciento, con ${safeScore} de ${safeTotal} aciertos.`,
      actionNote
    ]
  };
}
