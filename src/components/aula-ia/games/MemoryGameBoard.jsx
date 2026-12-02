import { useState, useEffect, useMemo, useRef } from 'react';
import { shuffleArray } from '../../../lib/aulaGames';
import { loadGameState, saveGameState } from './gameStorage';

export default function MemoryGameBoard({ storageKey, game, onWin }) {
  const saved = useMemo(() => loadGameState(storageKey, {}), [storageKey]);
  const [resetCount, setResetCount] = useState(0);

  // Limitar a 4 parejas máximo para no saturar la memoria de trabajo
  const basePairs = useMemo(() => (game.pairs || []).slice(0, 4), [game.pairs]);

  const leftItems = useMemo(() => {
    void resetCount;
    return basePairs.map((p, idx) => ({ pairId: idx, text: p.term }));
  }, [basePairs, resetCount]);

  const rightItems = useMemo(() => {
    void resetCount;
    return shuffleArray(basePairs.map((p, idx) => ({ pairId: idx, text: p.match })));
  }, [basePairs, resetCount]);

  const [selectedLeftId, setSelectedLeftId] = useState(null);
  const [wrongRightId, setWrongRightId] = useState(null);
  const [hintPairId, setHintPairId] = useState(null);

  const [matchedPairIds, setMatchedPairIds] = useState(() =>
    Array.isArray(saved.matchedPairIds) ? saved.matchedPairIds : []
  );
  const [moves, setMoves] = useState(() => (typeof saved.moves === 'number' ? saved.moves : 0));
  const timeoutRef = useRef(null);
  const hintTimeoutRef = useRef(null);
  const totalPairs = basePairs.length;
  const wonRef = useRef(totalPairs > 0 && matchedPairIds.length >= totalPairs);

  useEffect(() => {
    saveGameState(storageKey, { matchedPairIds, moves });
  }, [storageKey, matchedPairIds, moves]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (hintTimeoutRef.current) clearTimeout(hintTimeoutRef.current);
    };
  }, []);

  const isWon = totalPairs > 0 && matchedPairIds.length >= totalPairs;

  const handleReset = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (hintTimeoutRef.current) clearTimeout(hintTimeoutRef.current);
    wonRef.current = false;
    setSelectedLeftId(null);
    setWrongRightId(null);
    setHintPairId(null);
    setMatchedPairIds([]);
    setMoves(0);
    setResetCount((c) => c + 1);
  };

  const handleHint = () => {
    if (isWon) return;
    if (hintTimeoutRef.current) clearTimeout(hintTimeoutRef.current);

    const targetPairId =
      selectedLeftId !== null && !matchedPairIds.includes(selectedLeftId)
        ? selectedLeftId
        : basePairs.findIndex((_, idx) => !matchedPairIds.includes(idx));

    if (targetPairId < 0) return;
    setHintPairId(targetPairId);
    setSelectedLeftId(targetPairId);
    hintTimeoutRef.current = setTimeout(() => {
      setHintPairId(null);
    }, 2400);
  };

  const handlePickLeft = (pairId) => {
    if (matchedPairIds.includes(pairId)) return;
    setWrongRightId(null);
    setSelectedLeftId((prev) => (prev === pairId ? null : pairId));
  };

  const handlePickRight = (pairId) => {
    if (matchedPairIds.includes(pairId) || selectedLeftId === null) return;
    setMoves((m) => m + 1);

    if (selectedLeftId === pairId) {
      const nextMatched = [...matchedPairIds, pairId];
      setMatchedPairIds(nextMatched);
      setSelectedLeftId(null);
      setWrongRightId(null);
      setHintPairId(null);
      if (nextMatched.length >= totalPairs && !wonRef.current) {
        wonRef.current = true;
        onWin(15, { score: totalPairs, total: totalPairs });
      }
    } else {
      setWrongRightId(pairId);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        setWrongRightId(null);
      }, 950);
    }
  };

  return (
    <div className="aia-game-board-wrap">
      <div className="aia-game-status-strip">
        <span className="aia-tabular">
          Parejas unidas: <strong>{matchedPairIds.length}/{totalPairs}</strong> · Intentos:{' '}
          <strong>{moves}</strong>
        </span>

        <div className="aia-game-inline-actions">
          {!isWon && (
            <button
              type="button"
              className="aia-btn-secondary aia-btn-sm"
              onClick={handleHint}
              title="Resaltar una pareja como ayuda visual"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                lightbulb
              </span>
              <span>Pista</span>
            </button>
          )}
          <button
            type="button"
            className="aia-btn-secondary aia-btn-sm"
            onClick={handleReset}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>refresh</span>
            <span>Reiniciar</span>
          </button>
        </div>
      </div>

      {isWon && (
        <div className="aia-game-win-banner aia-game-win-spread">
          <div className="aia-game-win-text">
            <span className="material-symbols-outlined">emoji_events</span>
            <span>¡Excelente trabajo! Uniste las {totalPairs} ideas clave con claridad.</span>
          </div>
        </div>
      )}

      <div className="aia-guided-match-wrap">
        <p className="aia-guided-match-tip">
          {isWon
            ? '✓ Parejas guardadas y completadas.'
            : selectedLeftId === null
              ? '1. Toca una idea en la columna izquierda.'
              : '2. Ahora toca su llave correspondiente en la columna derecha.'}
        </p>

        <div className="aia-guided-match-grid">
          <div className="aia-guided-col">
            <div className="aia-guided-col-head term">
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                lightbulb
              </span>
              <span>Ideas del tema</span>
            </div>
            {leftItems.map((item) => {
              const isMatched = matchedPairIds.includes(item.pairId);
              const isSelected = selectedLeftId === item.pairId;
              const isHinted = hintPairId === item.pairId;
              return (
                <button
                  key={item.pairId}
                  type="button"
                  onClick={() => handlePickLeft(item.pairId)}
                  disabled={isMatched}
                  className={`aia-guided-card term ${isSelected ? 'selected' : ''} ${
                    isMatched ? 'matched' : ''
                  } ${isHinted ? 'hinted' : ''}`}
                >
                  <span className="aia-guided-badge aia-tabular">
                    {isMatched ? '✓' : item.pairId + 1}
                  </span>
                  <span className="aia-guided-text">{item.text}</span>
                </button>
              );
            })}
          </div>

          <div className="aia-guided-col">
            <div className="aia-guided-col-head match">
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                key
              </span>
              <span>Llaves para recordar</span>
            </div>
            {rightItems.map((item) => {
              const isMatched = matchedPairIds.includes(item.pairId);
              const isWrong = wrongRightId === item.pairId;
              const isHinted = hintPairId === item.pairId;
              return (
                <button
                  key={item.pairId}
                  type="button"
                  onClick={() => handlePickRight(item.pairId)}
                  disabled={isMatched || selectedLeftId === null}
                  className={`aia-guided-card match ${isMatched ? 'matched' : ''} ${
                    isWrong ? 'wrong' : ''
                  } ${isHinted ? 'hinted' : ''}`}
                >
                  <span className="aia-guided-badge aia-tabular">
                    {isMatched ? `✓ ${item.pairId + 1}` : '?'}
                  </span>
                  <span className="aia-guided-text">{item.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
