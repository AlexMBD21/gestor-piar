import { useState, useEffect, useMemo, useRef } from 'react';
import { loadGameState, saveGameState } from './gameStorage';

export default function FillSentenceBoard({ storageKey, game, isRecorded, onWin }) {
  const saved = useMemo(() => loadGameState(storageKey, {}), [storageKey]);
  const sentences = useMemo(() => game.sentences || [], [game.sentences]);
  const [answers, setAnswers] = useState(() =>
    saved.answers && typeof saved.answers === 'object' ? saved.answers : {}
  );

  const solvedCount = sentences.filter((s, idx) => answers[idx] === s.answer).length;
  const answeredCount = sentences.filter((_, idx) => Boolean(answers[idx])).length;
  const wrongCount = answeredCount - solvedCount;
  const isWon = sentences.length > 0 && solvedCount === sentences.length;
  const wonRef = useRef(Boolean(isRecorded));

  useEffect(() => {
    saveGameState(storageKey, { answers });
  }, [storageKey, answers]);

  useEffect(() => {
    if (sentences.length > 0 && answeredCount === sentences.length && !isRecorded && !wonRef.current) {
      wonRef.current = true;
      onWin(12, { score: solvedCount, total: sentences.length });
    }
  }, [sentences.length, answeredCount, solvedCount, isRecorded, onWin]);

  const handlePickOption = (idx, opt) => {
    const next = { ...answers, [idx]: opt };
    setAnswers(next);
    const nextAnswered = sentences.filter((_, i) => Boolean(next[i])).length;
    const nextSolved = sentences.filter((s, i) => next[i] === s.answer).length;
    if (sentences.length > 0 && nextAnswered === sentences.length) {
      wonRef.current = true;
      onWin(12, { score: nextSolved, total: sentences.length });
    }
  };

  return (
    <div className="aia-game-board-wrap">
      <div className="aia-game-status-strip">
        <span className="aia-tabular">
          Frases correctas: <strong>{solvedCount}/{sentences.length}</strong>
          {wrongCount > 0 && ` · Por corregir: ${wrongCount}`}
        </span>
        <button
          type="button"
          className="aia-btn-secondary aia-btn-sm"
          onClick={() => {
            wonRef.current = false;
            setAnswers({});
          }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>refresh</span>
          <span>Limpiar</span>
        </button>
      </div>

      {isWon ? (
        <div className="aia-game-win-banner">
          <span className="material-symbols-outlined">emoji_events</span>
          <span>¡Completaste todas las ideas clave! Ya estás listo para tu examen.</span>
        </div>
      ) : (
        answeredCount === sentences.length &&
        wrongCount > 0 && (
          <div className="aia-game-hint-banner">
            <span className="material-symbols-outlined">lightbulb</span>
            <span>
              ¡Actividad registrada! Puedes ajustar {wrongCount === 1 ? 'la opción en ámbar' : `las ${wrongCount} opciones en ámbar`} para perfeccionar, o pasar al examen.
            </span>
          </div>
        )
      )}

      <div className="aia-fill-stack">
        {sentences.map((s, idx) => {
          const chosen = answers[idx];
          const isCorrect = chosen === s.answer;
          const isWrong = Boolean(chosen && chosen !== s.answer);
          const parts = s.text.split('___');

          return (
            <div
              key={`${idx}-${s.answer}`}
              className={`aia-fill-card ${isCorrect ? 'correct' : ''} ${isWrong ? 'wrong' : ''}`}
            >
              <div className="aia-fill-card-top">
                <p className="aia-fill-sentence">
                  {parts[0]}
                  <span
                    className={`aia-fill-blank ${isCorrect ? 'ok' : ''} ${isWrong ? 'err' : ''}`}
                  >
                    {chosen || '______'}
                  </span>
                  {parts.slice(1).join('___')}
                </p>
              </div>

              <div className="aia-fill-options">
                {(s.options || []).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handlePickOption(idx, opt)}
                    className={`aia-fill-option-btn ${chosen === opt ? 'selected' : ''} ${
                      chosen === opt && isCorrect ? 'ok' : ''
                    } ${chosen === opt && isWrong ? 'err' : ''}`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
