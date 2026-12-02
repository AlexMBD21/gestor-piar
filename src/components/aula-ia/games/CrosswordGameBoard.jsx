import { useState, useEffect, useMemo, useRef } from 'react';
import { buildCrosswordLayout, normalizeCrosswordChar } from '../../../lib/aulaGames';
import { loadGameState, saveGameState } from './gameStorage';

export default function CrosswordGameBoard({ storageKey, game, isRecorded, onWin }) {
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
