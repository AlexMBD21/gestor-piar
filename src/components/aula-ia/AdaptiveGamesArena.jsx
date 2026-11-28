import { useState, useEffect, useMemo, useRef } from 'react';
import {
  getPackageGames,
  GAME_TYPES,
  shuffleArray,
  buildCrosswordLayout,
  normalizeCrosswordChar
} from '../../lib/aulaGames';
import { useAulaIa } from '../../context/AulaIaContext';

function loadGameState(storageKey, fallback) {
  if (!storageKey) return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function saveGameState(storageKey, value) {
  if (!storageKey) return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Ignorar cuota de almacenamiento
  }
}

function MemoryGameBoard({ storageKey, game, onWin }) {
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

function OrderStepsBoard({ storageKey, game, isRecorded, onWin }) {
  const saved = useMemo(() => loadGameState(storageKey, {}), [storageKey]);
  const initialSteps = useMemo(() => {
    const source = game.steps || [];
    if (
      Array.isArray(saved.ordered) &&
      saved.ordered.length === source.length &&
      saved.ordered.every((s) => source.includes(s))
    ) {
      return saved.ordered;
    }
    if (source.length < 2) return [...source];
    const shuffled = shuffleArray(source);
    if (shuffled.every((s, idx) => s === source[idx])) {
      return [...shuffled.slice(1), shuffled[0]];
    }
    return shuffled;
  }, [game.steps, saved.ordered]);

  const [ordered, setOrdered] = useState(initialSteps);
  const [checked, setChecked] = useState(Boolean(saved.checked));
  const [draggedIdx, setDraggedIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const correctCount = ordered.filter((s, idx) => s === game.steps?.[idx]).length;
  const allCorrect = ordered.length > 0 && correctCount === ordered.length;
  const wonRef = useRef(Boolean(isRecorded));

  useEffect(() => {
    saveGameState(storageKey, { ordered, checked });
  }, [storageKey, ordered, checked]);

  useEffect(() => {
    if (checked && !isRecorded && !wonRef.current) {
      wonRef.current = true;
      onWin(12, { score: correctCount, total: ordered.length });
    }
  }, [checked, isRecorded, correctCount, ordered.length, onWin]);

  const moveStep = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= ordered.length) return;
    setOrdered((prev) => {
      const next = [...prev];
      [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
      return next;
    });
    setChecked(false);
  };

  const reorderStep = (fromIdx, toIdx) => {
    if (
      fromIdx === null ||
      toIdx === null ||
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= ordered.length ||
      toIdx >= ordered.length
    ) {
      return;
    }
    setOrdered((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setChecked(false);
  };

  const handleDragStart = (e, idx) => {
    setDraggedIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDragOver = (e, idx) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIdx !== idx) {
      setDragOverIdx(idx);
    }
  };

  const handleDrop = (e, targetIdx) => {
    e.preventDefault();
    const fromIdx = draggedIdx !== null ? draggedIdx : Number(e.dataTransfer.getData('text/plain'));
    if (!Number.isNaN(fromIdx)) {
      reorderStep(fromIdx, targetIdx);
    }
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleDragEnd = () => {
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleCheck = () => {
    setChecked(true);
    wonRef.current = true;
    onWin(12, { score: correctCount, total: ordered.length });
  };

  const handleReshuffle = () => {
    wonRef.current = false;
    setChecked(false);
    setDraggedIdx(null);
    setDragOverIdx(null);
    setOrdered(shuffleArray(game.steps || []));
  };

  return (
    <div className="aia-game-board-wrap">
      <div className="aia-game-status-strip">
        <span>
          Arrastra con el mouse o usa las flechas para ordenar del <strong>1</strong> al{' '}
          <strong>{ordered.length}</strong> y pulsa <strong>Comprobar Orden</strong>
        </span>
        <div className="aia-game-inline-actions">
          <button type="button" className="aia-btn-secondary aia-btn-sm" onClick={handleReshuffle}>
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>shuffle</span>
            <span>Mezclar</span>
          </button>
          <button type="button" className="aia-btn-primary aia-btn-sm" onClick={handleCheck}>
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>fact_check</span>
            <span>Comprobar Orden</span>
          </button>
        </div>
      </div>

      {checked && (
        <div className={allCorrect ? 'aia-game-win-banner aia-game-win-spread' : 'aia-game-hint-banner'}>
          <div className="aia-game-win-text">
            <span className="material-symbols-outlined">
              {allCorrect ? 'emoji_events' : 'lightbulb'}
            </span>
            <span>
              {allCorrect
                ? '¡Secuencia perfecta! Dominaste el orden lógico paso a paso.'
                : `Tienes ${correctCount} de ${ordered.length} pasos en su lugar exacto. Ajusta los resaltados en ámbar y vuelve a comprobar.`}
            </span>
          </div>
        </div>
      )}

      <div className="aia-order-list">
        {ordered.map((stepText, idx) => {
          const isRightSpot = checked && stepText === game.steps?.[idx];
          const isWrongSpot = checked && !isRightSpot;
          const isDragging = draggedIdx === idx;
          const isDragOver = dragOverIdx === idx && draggedIdx !== null && draggedIdx !== idx;
          return (
            <div
              key={`${idx}-${stepText.slice(0, 12)}`}
              draggable
              onDragStart={(e) => handleDragStart(e, idx)}
              onDragOver={(e) => handleDragOver(e, idx)}
              onDragLeave={() => {
                if (dragOverIdx === idx) setDragOverIdx(null);
              }}
              onDrop={(e) => handleDrop(e, idx)}
              onDragEnd={handleDragEnd}
              className={`aia-order-row ${isRightSpot ? 'correct' : ''} ${
                isWrongSpot ? 'wrong' : ''
              } ${isDragging ? 'dragging' : ''} ${isDragOver ? 'drag-over' : ''}`}
            >
              <span
                className="aia-order-drag-handle"
                title="Arrastra para mover este paso"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined">drag_indicator</span>
              </span>
              <span className="aia-order-num aia-tabular">{idx + 1}</span>
              <span className="aia-order-text">{stepText}</span>
              <div className="aia-order-arrows">
                <button
                  type="button"
                  className="aia-order-arrow-btn"
                  onClick={() => moveStep(idx, -1)}
                  disabled={idx === 0}
                  title="Subir paso"
                  aria-label={`Subir paso ${idx + 1}`}
                >
                  <span className="material-symbols-outlined">arrow_upward</span>
                </button>
                <button
                  type="button"
                  className="aia-order-arrow-btn"
                  onClick={() => moveStep(idx, 1)}
                  disabled={idx === ordered.length - 1}
                  title="Bajar paso"
                  aria-label={`Bajar paso ${idx + 1}`}
                >
                  <span className="material-symbols-outlined">arrow_downward</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CrosswordGameBoard({ storageKey, game, isRecorded, onWin }) {
  const saved = useMemo(() => loadGameState(storageKey, {}), [storageKey]);
  const layout = useMemo(
    () => game.layout || buildCrosswordLayout(game.entries || []),
    [game.layout, game.entries]
  );

  const { words, cellMap, wordCells } = useMemo(() => {
    const list = layout?.words || [];
    const cMap = new Map();
    const wCells = new Map();

    for (const w of list) {
      const dr = w.dir === 'down' ? 1 : 0;
      const dc = w.dir === 'across' ? 1 : 0;
      const keys = [];
      for (let i = 0; i < w.answer.length; i += 1) {
        const r = w.row + dr * i;
        const c = w.col + dc * i;
        const key = `${r},${c}`;
        keys.push(key);
        const existing = cMap.get(key);
        if (existing) {
          existing.wordIds.push(w.id);
          if (i === 0 && !existing.number) existing.number = w.number;
        } else {
          cMap.set(key, {
            row: r,
            col: c,
            letter: w.answer[i],
            number: i === 0 ? w.number : null,
            wordIds: [w.id]
          });
        }
      }
      wCells.set(w.id, keys);
    }

    return { words: list, cellMap: cMap, wordCells: wCells };
  }, [layout]);

  const [inputs, setInputs] = useState(() =>
    saved.inputs && typeof saved.inputs === 'object' ? saved.inputs : {}
  );
  const [checked, setChecked] = useState(Boolean(saved.checked));
  const [activeCellKey, setActiveCellKey] = useState(null);
  const [typingDir, setTypingDir] = useState('across');
  const [hintedKeys, setHintedKeys] = useState([]);
  const inputRefs = useRef({});
  const wonRef = useRef(Boolean(isRecorded));

  useEffect(() => {
    saveGameState(storageKey, { inputs, checked });
  }, [storageKey, inputs, checked]);

  const solvedWordIds = useMemo(() => {
    const set = new Set();
    for (const w of words) {
      const keys = wordCells.get(w.id) || [];
      if (
        keys.length === w.answer.length &&
        keys.every((k, idx) => (inputs[k] || '') === w.answer[idx])
      ) {
        set.add(w.id);
      }
    }
    return set;
  }, [words, wordCells, inputs]);

  const solvedCount = solvedWordIds.size;
  const totalWords = words.length;
  const isWon = totalWords > 0 && solvedCount === totalWords;

  const focusCell = (key) => {
    setActiveCellKey(key);
    requestAnimationFrame(() => {
      const el = inputRefs.current[key];
      if (el) el.focus();
    });
  };

  const evaluateWin = (nextInputs) => {
    if (totalWords === 0) return;
    let nextSolved = 0;
    for (const w of words) {
      const keys = wordCells.get(w.id) || [];
      if (
        keys.length === w.answer.length &&
        keys.every((k, idx) => (nextInputs[k] || '') === w.answer[idx])
      ) {
        nextSolved += 1;
      }
    }
    if (nextSolved === totalWords && !wonRef.current) {
      wonRef.current = true;
      setChecked(true);
      onWin(15, { score: totalWords, total: totalWords });
    }
  };

  if (!layout || totalWords === 0) return null;

  const resolveCellDir = (cell, currentDir) => {
    const hasHoriz =
      cellMap.has(`${cell.row},${cell.col + 1}`) || cellMap.has(`${cell.row},${cell.col - 1}`);
    const hasVert =
      cellMap.has(`${cell.row + 1},${cell.col}`) || cellMap.has(`${cell.row - 1},${cell.col}`);
    if (hasHoriz && !hasVert) return 'across';
    if (hasVert && !hasHoriz) return 'down';
    return currentDir;
  };

  const handleCellSelect = (key) => {
    const cell = cellMap.get(key);
    if (!cell) return;
    setTypingDir((prev) => resolveCellDir(cell, prev));
    setActiveCellKey(key);
  };

  const handleCellChange = (key, rawValue) => {
    const cell = cellMap.get(key);
    if (!cell) return;
    const normalized = normalizeCrosswordChar(rawValue);
    const char = normalized ? normalized.slice(-1) : '';
    const nextInputs = { ...inputs, [key]: char };
    setInputs(nextInputs);
    setChecked(false);
    evaluateWin(nextInputs);

    if (char) {
      const dir = resolveCellDir(cell, typingDir);
      const nextKey =
        dir === 'across' ? `${cell.row},${cell.col + 1}` : `${cell.row + 1},${cell.col}`;
      if (cellMap.has(nextKey)) {
        focusCell(nextKey);
      }
    }
  };

  const handleCellKeyDown = (e, key) => {
    const cell = cellMap.get(key);
    if (!cell) return;

    if (e.key === 'Backspace') {
      e.preventDefault();
      if (inputs[key]) {
        setInputs((prev) => ({ ...prev, [key]: '' }));
        setChecked(false);
      } else {
        const dir = resolveCellDir(cell, typingDir);
        const prevKey =
          dir === 'across' ? `${cell.row},${cell.col - 1}` : `${cell.row - 1},${cell.col}`;
        if (cellMap.has(prevKey)) {
          setInputs((prev) => ({ ...prev, [prevKey]: '' }));
          setChecked(false);
          focusCell(prevKey);
        }
      }
      return;
    }

    const dirMap = {
      ArrowRight: [0, 1, 'across'],
      ArrowLeft: [0, -1, 'across'],
      ArrowDown: [1, 0, 'down'],
      ArrowUp: [-1, 0, 'down']
    };
    const move = dirMap[e.key];
    if (move) {
      e.preventDefault();
      const [dr, dc, nextDir] = move;
      const nextKey = `${cell.row + dr},${cell.col + dc}`;
      if (cellMap.has(nextKey)) {
        setTypingDir(nextDir);
        focusCell(nextKey);
      }
    }
  };

  const handleHint = () => {
    if (isWon) return;
    // Si el estudiante tiene una casilla activa vacía o incorrecta, revelar esa letra primero
    if (activeCellKey && cellMap.has(activeCellKey)) {
      const activeCell = cellMap.get(activeCellKey);
      if ((inputs[activeCellKey] || '') !== activeCell.letter) {
        const nextInputs = { ...inputs, [activeCellKey]: activeCell.letter };
        setInputs(nextInputs);
        setHintedKeys((prev) => (prev.includes(activeCellKey) ? prev : [...prev, activeCellKey]));
        evaluateWin(nextInputs);
        return;
      }
    }

    for (const w of words) {
      const keys = wordCells.get(w.id) || [];
      const targetIdx = keys.findIndex((k, idx) => (inputs[k] || '') !== w.answer[idx]);
      if (targetIdx >= 0) {
        const targetKey = keys[targetIdx];
        const nextInputs = { ...inputs, [targetKey]: w.answer[targetIdx] };
        setInputs(nextInputs);
        setHintedKeys((prev) => (prev.includes(targetKey) ? prev : [...prev, targetKey]));
        evaluateWin(nextInputs);
        focusCell(targetKey);
        return;
      }
    }
  };

  const handleCheck = () => {
    setChecked(true);
    wonRef.current = true;
    onWin(15, { score: solvedCount, total: totalWords });
  };

  const handleReset = () => {
    wonRef.current = false;
    setInputs({});
    setChecked(false);
    setHintedKeys([]);
    setActiveCellKey(null);
  };

  const gridCells = [];
  for (let r = 0; r < layout.rows; r += 1) {
    for (let c = 0; c < layout.cols; c += 1) {
      gridCells.push({ r, c, key: `${r},${c}`, cell: cellMap.get(`${r},${c}`) || null });
    }
  }

  return (
    <div className="aia-game-board-wrap">
      <div className="aia-game-status-strip">
        <span className="aia-tabular">
          Palabras completas: <strong>{solvedCount}/{totalWords}</strong>
        </span>
        <div className="aia-game-inline-actions">
          {!isWon && (
            <button
              type="button"
              className="aia-btn-secondary aia-btn-sm"
              onClick={handleHint}
              title="Revelar una letra de apoyo"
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
          <button
            type="button"
            className="aia-btn-primary aia-btn-sm"
            onClick={handleCheck}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>fact_check</span>
            <span>Comprobar</span>
          </button>
        </div>
      </div>

      {isWon ? (
        <div className="aia-game-win-banner aia-game-win-spread">
          <div className="aia-game-win-text">
            <span className="material-symbols-outlined">emoji_events</span>
            <span>¡Crucigrama completado! Dominaste las {totalWords} palabras clave del tema.</span>
          </div>
        </div>
      ) : (
        checked && (
          <div className="aia-game-hint-banner aia-game-win-spread">
            <div className="aia-game-win-text">
              <span className="material-symbols-outlined">lightbulb</span>
              <span>
                Llevas {solvedCount} de {totalWords} palabras correctas. Revisa las casillas en ámbar o usa el botón Pista.
              </span>
            </div>
          </div>
        )
      )}

      <div className="aia-cw-layout">
        <div className="aia-cw-grid-scroll">
          <div
            className="aia-cw-grid"
            role="grid"
            aria-label="Cuadrícula del crucigrama"
            style={{ '--cw-cols': layout.cols }}
          >
            {gridCells.map(({ key, cell }) => {
              if (!cell) {
                return <div key={key} className="aia-cw-block" aria-hidden="true" />;
              }

              const value = inputs[key] || '';
              const isSelectedCell = activeCellKey === key;
              const isWordSolved = cell.wordIds.some((id) => solvedWordIds.has(id));
              const isCorrect = (checked && value && value === cell.letter) || isWordSolved;
              const isWrong = checked && !isWordSolved && Boolean(value) && value !== cell.letter;
              const isHinted = hintedKeys.includes(key) && value === cell.letter;

              return (
                <div
                  key={key}
                  className={`aia-cw-cell ${isSelectedCell ? 'active' : ''} ${
                    isCorrect ? 'correct' : ''
                  } ${isWrong ? 'wrong' : ''} ${isHinted ? 'hinted' : ''}`}
                >
                  {cell.number && (
                    <span className="aia-cw-num aia-tabular" aria-hidden="true">
                      {cell.number}
                    </span>
                  )}
                  <input
                    ref={(el) => {
                      if (el) inputRefs.current[key] = el;
                      else delete inputRefs.current[key];
                    }}
                    type="text"
                    inputMode="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={2}
                    value={value}
                    aria-label={`Fila ${cell.row + 1}, columna ${cell.col + 1}${
                      cell.number ? `, casilla ${cell.number}` : ''
                    }`}
                    onFocus={() => handleCellSelect(key)}
                    onClick={() => handleCellSelect(key)}
                    onChange={(e) => handleCellChange(key, e.target.value)}
                    onKeyDown={(e) => handleCellKeyDown(e, key)}
                    className="aia-cw-input"
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="aia-cw-clues">
          <div className="aia-cw-clue-group">
            <div className="aia-cw-clue-heading">
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                quiz
              </span>
              <span>Pistas</span>
            </div>
            <div className="aia-cw-clue-list">
              {words.map((w) => {
                const isDone = solvedWordIds.has(w.id);
                return (
                  <div
                    key={w.id}
                    className={`aia-cw-clue-item ${isDone ? 'solved' : ''}`}
                  >
                    <span className="aia-cw-clue-num aia-tabular">
                      {isDone ? '✓' : w.number}
                    </span>
                    <span className="aia-cw-clue-text">
                      {w.clue}{' '}
                      <em className="aia-cw-clue-len aia-tabular">({w.answer.length})</em>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FillSentenceBoard({ storageKey, game, isRecorded, onWin }) {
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

export default function AdaptiveGamesArena({
  pkg,
  activity,
  isMirrorPreview = false,
  fullscreenButton = null,
  onBackToVideo,
  onCompleteGames
}) {
  const { recordGameTelemetry } = useAulaIa();
  const games = useMemo(() => getPackageGames(pkg), [pkg]);
  const [activeGameIdx, setActiveGameIdx] = useState(0);

  const safeIdx = Math.min(activeGameIdx, Math.max(0, games.length - 1));
  const activeGame = games[safeIdx];
  const completedIds = isMirrorPreview ? [] : activity?.gamesCompleted || [];

  if (!activeGame) return null;

  const meta = GAME_TYPES[activeGame.type] || GAME_TYPES.memory;
  const completedCount = completedIds.filter((id) => games.some((g) => g.id === id)).length;
  const gameStorageKey =
    !isMirrorPreview && pkg?.id && activeGame?.id
      ? `piar_game_state_${pkg.id}_${activeGame.id}`
      : null;

  const handleGameWon = (addedSeconds = 10, scoreData = null) => {
    if (isMirrorPreview) return;
    const gameLabel = activeGame.type === 'memory' ? 'Une Parejas' : meta.label;
    recordGameTelemetry(pkg.id, {
      gameId: activeGame.id,
      gameLabel,
      totalGames: games.length,
      addedSeconds,
      completed: true,
      score: scoreData?.score ?? null,
      total: scoreData?.total ?? null
    });
  };

  const handleGoNextGame = () => {
    if (safeIdx < games.length - 1) {
      setActiveGameIdx(safeIdx + 1);
    } else if (onCompleteGames) {
      onCompleteGames();
    }
  };

  return (
    <div className="aia-media-surface">
      {/* Cabecera con tipo de juego y progreso */}
      <div className="aia-media-header">
        <div className="aia-media-title-group">
          <span className="aia-step-pill">PASO 03 · Juegos Didácticos</span>
          <span className="aia-badge-soft">{meta.skill}</span>
        </div>

        <div className="aia-media-header-right">
          <div className="aia-telemetry-chip">
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
              sports_esports
            </span>
            <span className="aia-tabular">
              Juegos realizados: {completedCount}/{games.length}
            </span>
          </div>
          {fullscreenButton}
        </div>
      </div>

      {/* Selector entre los juegos generados */}
      <div className="aia-games-tabs" role="tablist" aria-label="Juegos adaptativos">
        {games.map((g, idx) => {
          const gMeta = GAME_TYPES[g.type] || GAME_TYPES.memory;
          const tabLabel = g.type === 'memory' ? 'Une Parejas' : gMeta.label;
          const isCurrent = idx === safeIdx;
          const isDone = completedIds.includes(g.id);
          const gScore = activity?.gamesScores?.[g.id];
          const isPerfect = isDone && (!gScore || gScore.percentage >= 100);
          const isNeedsPractice = isDone && gScore && gScore.percentage < 100;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGameIdx(idx)}
              className={`aia-game-tab ${isCurrent ? 'active' : ''} ${
                isPerfect ? 'done' : isNeedsPractice ? 'practiced' : ''
              }`}
              title={
                isPerfect
                  ? '¡Excelente! Completado al 100%'
                  : isNeedsPractice
                    ? 'Actividad realizada (puedes volver a practicar para mejorar)'
                    : 'Pendiente por realizar'
              }
            >
              <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                {gMeta.icon}
              </span>
              <span className="aia-game-tab-label">{tabLabel}</span>
              {isPerfect && <span className="aia-game-done-check">✓</span>}
              {isNeedsPractice && (
                <span className="material-symbols-outlined aia-game-practiced-icon">
                  autorenew
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Escenario del juego activo */}
      <div className="aia-game-stage aia-stage-scroll-body">
        <div className="aia-game-stage-header">
          <h3 className="aia-slide-heading">{activeGame.title}</h3>
          <p className="aia-game-instructions">
            {activeGame.type === 'memory'
              ? 'Relaciona cada idea del tema con su llave clave. Tu progreso se guarda automáticamente.'
              : activeGame.instructions}
          </p>
        </div>

        {activeGame.type === 'memory' && (
          <MemoryGameBoard
            key={`${pkg.id}-${activeGame.id}`}
            storageKey={gameStorageKey}
            game={activeGame}
            onWin={handleGameWon}
          />
        )}
        {activeGame.type === 'order' && (
          <OrderStepsBoard
            key={`${pkg.id}-${activeGame.id}`}
            storageKey={gameStorageKey}
            game={activeGame}
            isRecorded={completedIds.includes(activeGame.id)}
            onWin={handleGameWon}
          />
        )}
        {activeGame.type === 'crossword' && (
          <CrosswordGameBoard
            key={`${pkg.id}-${activeGame.id}`}
            storageKey={gameStorageKey}
            game={activeGame}
            isRecorded={completedIds.includes(activeGame.id)}
            onWin={handleGameWon}
          />
        )}
        {activeGame.type === 'fill' && (
          <FillSentenceBoard
            key={`${pkg.id}-${activeGame.id}`}
            storageKey={gameStorageKey}
            game={activeGame}
            isRecorded={completedIds.includes(activeGame.id)}
            onWin={handleGameWon}
          />
        )}
      </div>

      {/* Navegación paso a paso por los juegos y al final paso al Examen */}
      <div className="aia-slide-footer">
        {safeIdx > 0 ? (
          <button
            type="button"
            className="aia-btn-secondary"
            onClick={() => setActiveGameIdx((idx) => Math.max(0, idx - 1))}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              arrow_back
            </span>
            <span>Juego anterior</span>
          </button>
        ) : onBackToVideo ? (
          <button type="button" className="aia-btn-secondary" onClick={onBackToVideo}>
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              arrow_back
            </span>
            <span>Volver a Video</span>
          </button>
        ) : (
          <span className="aia-slide-footer-spacer" aria-hidden="true" />
        )}

        <span className="aia-slide-counter aia-tabular">
          Juego {safeIdx + 1} de {games.length} ·{' '}
          {completedCount === games.length
            ? '✓ Todos realizados'
            : `${completedCount}/${games.length} realizados`}
        </span>

        {safeIdx < games.length - 1 ? (
          <button type="button" className="aia-btn-primary" onClick={handleGoNextGame}>
            <span>Siguiente juego</span>
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              arrow_forward
            </span>
          </button>
        ) : (
          onCompleteGames && (
            <button type="button" className="aia-btn-primary" onClick={onCompleteGames}>
              <span>Pasar a Mi Examen de Refuerzo</span>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                quiz
              </span>
            </button>
          )
        )}
      </div>
    </div>
  );
}
